import { describe, expect, it } from 'vitest';
import {
  advanceDialog,
  executeCommand,
  startGame,
  submitInputAnswer,
  updatePosition,
} from '../runtime';
import { parseXml } from '../simpleXml';
import { convertUrwigoXml } from '../urwigoImporter';
import { readZipEntries } from '../zipReader';

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function u16(n: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, n, true);
  return b;
}

function u32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, true);
  return b;
}

async function buildTestZip(
  files: Array<{ nameBytes: Uint8Array; data: Uint8Array; deflate?: boolean; utf8?: boolean }>
): Promise<Uint8Array> {
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const flags = f.utf8 ? 0x0800 : 0;
    const method = f.deflate ? 8 : 0;
    let payload: Uint8Array;
    if (f.deflate) {
      const copy = new Uint8Array(f.data.byteLength);
      copy.set(f.data);
      const stream = new Blob([copy]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      payload = new Uint8Array(await new Response(stream).arrayBuffer());
    } else {
      payload = f.data;
    }

    const localHeader = concatBytes([
      u32(0x04034b50),
      u16(20),
      u16(flags),
      u16(method),
      u16(0),
      u16(0),
      u32(0), // CRC unused by reader
      u32(payload.length),
      u32(f.data.length),
      u16(f.nameBytes.length),
      u16(0),
      f.nameBytes,
    ]);
    localParts.push(localHeader, payload);

    const cdHeader = concatBytes([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(flags),
      u16(method),
      u16(0),
      u16(0),
      u32(0),
      u32(payload.length),
      u32(f.data.length),
      u16(f.nameBytes.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      f.nameBytes,
    ]);
    cdParts.push(cdHeader);
    offset += localHeader.length + payload.length;
  }

  const cdBytes = concatBytes(cdParts);
  const eocd = concatBytes([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(cdBytes.length),
    u32(offset),
    u16(0),
  ]);

  return concatBytes([...localParts, cdBytes, eocd]);
}

describe('simpleXml', () => {
  it('parses namespaces, attributes, self-closing tags, entities, comments, and CDATA', () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <!-- comment -->
      <Wherigo:WigoCartridge key="k1">
        <Name><System:String>Test &amp; Demo &lt;1&gt; &#65; &#x42;</System:String></Name>
        <Empty xsi:nil="true" />
        <Raw><![CDATA[a < b && c > d]]></Raw>
      </Wherigo:WigoCartridge>`;
    const doc = parseXml(xml);
    expect(doc.localName).toBe('WigoCartridge');
    expect(doc.attrs.key).toBe('k1');
    expect(doc.children[0].children[0].text).toBe('Test & Demo <1> A B');
    expect(doc.children[1].attrs['xsi:nil']).toBe('true');
    expect(doc.children[2].text).toBe('a < b && c > d');
  });
});

describe('zipReader', () => {
  it('reads stored and deflate entries including UTF-8 and CP437 German umlauts', async () => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    // CP437 bytes for "schönes.txt" (ö = 0x94)
    const cp437Name = new Uint8Array([
      0x73, 0x63, 0x68, 0x94, 0x6e, 0x65, 0x73, 0x2e, 0x74, 0x78, 0x74,
    ]);

    const zip = await buildTestZip([
      { nameBytes: enc.encode('stored/test.txt'), data: enc.encode('hello'), deflate: false, utf8: true },
      { nameBytes: enc.encode('übungen/spiel.urwigo'), data: enc.encode('<root>deflated!</root>'), deflate: true, utf8: true },
      { nameBytes: cp437Name, data: enc.encode('umlaut-cp437'), deflate: true, utf8: false },
      { nameBytes: enc.encode('__MACOSX/._ignore'), data: enc.encode('junk'), deflate: false, utf8: true },
    ]);

    const entries = await readZipEntries(zip);
    expect(entries.map((e) => e.path)).toEqual([
      'stored/test.txt',
      'übungen/spiel.urwigo',
      'schönes.txt',
    ]);
    expect(dec.decode(entries[0].bytes)).toBe('hello');
    expect(dec.decode(entries[1].bytes)).toBe('<root>deflated!</root>');
    expect(dec.decode(entries[2].bytes)).toBe('umlaut-cp437');
  });
});

describe('urwigoImporter', () => {
  const sampleUrwigo = `<?xml version="1.0" encoding="utf-8"?>
<Wherigo:WigoCartridge xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:Wherigo="clr-namespace:Urwigo" xmlns:System="clr-namespace:System" xmlns:Actions="clr-namespace:Actions" key="cart1">
  <Name><System:String>Test Wherigo-Cache</System:String></Name>
  <Description><System:String>Ein toller Wherigo zum Testen.</System:String></Description>
  <Author><System:String>ReneFFM</System:String></Author>
  <StartingLocation>
    <Wherigo:WigoCoordinate>
      <Latitude><System:Double>49.99</System:Double></Latitude>
      <Longtitude><System:Double>8.68</System:Double></Longtitude>
    </Wherigo:WigoCoordinate>
  </StartingLocation>
  <Media>
    <Wherigo:WigoMedia key="m1">
      <Name><System:String>Startbild</System:String></Name>
      <Type><Wherigo:WigoMediaType>Image</Wherigo:WigoMediaType></Type>
      <Resources><Wherigo:WigoResource><Filename><System:String>start.png</System:String></Filename></Wherigo:WigoResource></Resources>
    </Wherigo:WigoMedia>
  </Media>
  <Zones>
    <Wherigo:WigoZone key="z1">
      <Name><System:String>Startzone</System:String></Name>
      <Visible><System:Boolean>True</System:Boolean></Visible>
      <Active><System:Boolean>True</System:Boolean></Active>
      <Image><Wherigo:WigoMedia xsi:nil="true" ref="m1" /></Image>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.989</System:Double></Latitude><Longtitude><System:Double>8.679</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.989</System:Double></Latitude><Longtitude><System:Double>8.681</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.991</System:Double></Latitude><Longtitude><System:Double>8.681</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.991</System:Double></Latitude><Longtitude><System:Double>8.679</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <EnterAction>
        <Actions:EventAction>
          <Enabled><System:Boolean>True</System:Boolean></Enabled>
          <Actions>
            <Actions:InputAction>
              <Enabled><System:Boolean>True</System:Boolean></Enabled>
              <InputContent>
                <Actions:ObjectExpressionAction>
                  <Enabled><System:Boolean>True</System:Boolean></Enabled>
                  <Target>
                    <Wherigo:WigoInput key="in1">
                      <Name><System:String>Startfrage</System:String></Name>
                      <Text><System:String>Code?</System:String></Text>
                      <InputType><Wherigo:WigoInputType>MultipleChoice</Wherigo:WigoInputType></InputType>
                      <Choices><System:String>A</System:String></Choices>
                      <Choices><System:String>B</System:String></Choices>
                      <GetInputAction>
                        <Actions:EventAction>
                          <Enabled><System:Boolean>True</System:Boolean></Enabled>
                          <Actions>
                            <Actions:IfElseAction>
                              <Enabled><System:Boolean>True</System:Boolean></Enabled>
                              <Actions>
                                <Actions:IfElseBranchAction>
                                  <Enabled><System:Boolean>True</System:Boolean></Enabled>
                                  <Condition>
                                    <Actions:CompareExpressionAction>
                                      <Operator><Actions:CompareExpressionOperator>Equal</Actions:CompareExpressionOperator></Operator>
                                      <LeftContent><Actions:InputAnswerExpressionAction /></LeftContent>
                                      <RightContent><Actions:ValueExpressionAction><Value><System:String>B</System:String></Value></Actions:ValueExpressionAction></RightContent>
                                    </Actions:CompareExpressionAction>
                                  </Condition>
                                  <Actions>
                                    <Actions:SetAction>
                                      <LeftContent><Actions:ObjectPropertyReferenceExpressionAction><Target><Wherigo:WigoZone xsi:nil="true" ref="z1" /></Target><Property><System:String>Active</System:String></Property></Actions:ObjectPropertyReferenceExpressionAction></LeftContent>
                                      <RightContent><Actions:ValueExpressionAction><Value><System:Boolean>False</System:Boolean></Value></Actions:ValueExpressionAction></RightContent>
                                    </Actions:SetAction>
                                  </Actions>
                                  <Actions>
                                    <Actions:SetAction>
                                      <LeftContent><Actions:ObjectPropertyReferenceExpressionAction><Target><Wherigo:WigoZone key="z2">
                                        <Name><System:String>Geheimes Final</System:String></Name>
                                        <Visible><System:Boolean>False</System:Boolean></Visible>
                                        <Active><System:Boolean>False</System:Boolean></Active>
                                        <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.992</System:Double></Latitude><Longtitude><System:Double>8.682</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
                                        <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.992</System:Double></Latitude><Longtitude><System:Double>8.684</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
                                        <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.994</System:Double></Latitude><Longtitude><System:Double>8.684</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
                                        <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.994</System:Double></Latitude><Longtitude><System:Double>8.682</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
                                        <EnterAction>
                                          <Actions:EventAction>
                                            <Enabled><System:Boolean>True</System:Boolean></Enabled>
                                            <Actions>
                                              <Actions:MessageBoxAction>
                                                <Text><Actions:ValueExpressionAction><Value><System:String>Ziel erreicht! N 49° 59.580' E 008° 40.980'</System:String></Value></Actions:ValueExpressionAction></Text>
                                                <Button1Text><System:String>Ja</System:String></Button1Text>
                                                <Button2Text><System:String>Nein</System:String></Button2Text>
                                                <ButtonClickedAction>
                                                  <Actions:DoAction>
                                                    <Actions>
                                                      <Actions:IfElseAction>
                                                        <Actions>
                                                          <Actions:IfElseBranchAction>
                                                            <Condition><Actions:MessageBoxButtonExpressionAction><Button><Actions:WigoMessageBoxButton>Button1</Actions:WigoMessageBoxButton></Button></Actions:MessageBoxButtonExpressionAction></Condition>
                                                            <Actions>
                                                              <Actions:SetAction>
                                                                <LeftContent><Actions:ObjectPropertyReferenceExpressionAction><Target><Wherigo:WigoCartridge xsi:nil="true" ref="cart1" /></Target><Property><System:String>Complete</System:String></Property></Actions:ObjectPropertyReferenceExpressionAction></LeftContent>
                                                                <RightContent><Actions:ValueExpressionAction><Value><System:Boolean>True</System:Boolean></Value></Actions:ValueExpressionAction></RightContent>
                                                              </Actions:SetAction>
                                                            </Actions>
                                                          </Actions:IfElseBranchAction>
                                                        </Actions>
                                                        <Actions>
                                                          <Actions:IfElseBranchAction>
                                                            <Condition><Actions:IExpressionAction xsi:nil="true" /></Condition>
                                                          </Actions:IfElseBranchAction>
                                                        </Actions>
                                                      </Actions:IfElseAction>
                                                    </Actions>
                                                  </Actions:DoAction>
                                                </ButtonClickedAction>
                                              </Actions:MessageBoxAction>
                                            </Actions>
                                          </Actions:EventAction>
                                        </EnterAction>
                                      </Wherigo:WigoZone></Target><Property><System:String>Active</System:String></Property></Actions:ObjectPropertyReferenceExpressionAction></LeftContent>
                                      <RightContent><Actions:ValueExpressionAction><Value><System:Boolean>True</System:Boolean></Value></Actions:ValueExpressionAction></RightContent>
                                    </Actions:SetAction>
                                  </Actions>
                                </Actions:IfElseBranchAction>
                              </Actions>
                              <Actions>
                                <Actions:IfElseBranchAction>
                                  <Condition><Actions:IExpressionAction xsi:nil="true" /></Condition>
                                  <Actions>
                                    <Actions:InputAction>
                                      <InputContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoInput xsi:nil="true" ref="in1" /></Target></Actions:ObjectExpressionAction></InputContent>
                                    </Actions:InputAction>
                                  </Actions>
                                </Actions:IfElseBranchAction>
                              </Actions>
                            </Actions:IfElseAction>
                          </Actions>
                        </Actions:EventAction>
                      </GetInputAction>
                    </Wherigo:WigoInput>
                  </Target>
                </Actions:ObjectExpressionAction>
              </InputContent>
            </Actions:InputAction>
          </Actions>
        </Actions:EventAction>
      </EnterAction>
    </Wherigo:WigoZone>
    <Wherigo:WigoZone xsi:nil="true" ref="z2" />
  </Zones>
  <UserFunctions><System:String>function custom() end</System:String></UserFunctions>
</Wherigo:WigoCartridge>`;

  it('converts nested zones, inputs, 2-button dialogs, Lua warnings, sanitizes trademarks, and runs end-to-end', () => {
    const res = convertUrwigoXml(sampleUrwigo);
    expect(res.game.status).toBe('draft');
    expect(res.game.meta.title).toBe('Test GPS-Abenteuer');
    expect(res.game.meta.title.toLowerCase()).not.toContain('wherigo');
    expect(res.game.meta.description.toLowerCase()).not.toContain('wherigo');
    expect(res.report.zonesCount).toBe(2);
    expect(res.report.inputsCount).toBe(1);
    expect(res.report.dialogsCount).toBe(1);
    expect(res.report.mediaReferencedCount).toBe(1);
    expect(res.report.warnings.some((w) => w.includes('Lua-Code'))).toBe(true);
    expect(res.game.luaScript).toContain('function custom() end');

    const hiddenZone = res.game.zones.find((z) => z.name === 'Geheimes Final')!;
    expect(hiddenZone.showOnMap).toBe(false);
    expect(hiddenZone.active).toBe(false);
    expect(hiddenZone.visible).toBe(false);

    // End-to-end runtime playthrough
    let state = startGame(res.game);
    state = updatePosition(res.game, state, { lat: 49.99, lng: 8.68 });
    expect(state.pendingInputQueue).toHaveLength(1);

    // Wrong answer re-prompts
    state = submitInputAnswer(res.game, state, state.pendingInputQueue[0], 'A').state;
    expect(state.pendingInputQueue).toHaveLength(1);

    // Correct answer unlocks hidden final zone
    state = submitInputAnswer(res.game, state, state.pendingInputQueue[0], 'B').state;
    expect(state.zoneStates[hiddenZone.id].active).toBe(true);
    expect(state.zoneStates[hiddenZone.id].visible).toBe(false);

    // Enter final zone -> opens 2-button dialog
    state = updatePosition(res.game, state, { lat: 49.993, lng: 8.683 });
    expect(state.activeDialog).not.toBeNull();
    const dlg = res.game.dialogs.find((d) => d.id === state.activeDialog!.dialogId)!;
    const nodeMain = dlg.nodes.find((n) => n.id === state.activeDialog!.currentNodeId)!;
    const yesChoice = nodeMain.choices.find((c) => c.label === 'Ja')!;

    state = advanceDialog(res.game, state, yesChoice.id).state;
    const nodeYes = dlg.nodes.find((n) => n.id === state.activeDialog!.currentNodeId)!;
    state = advanceDialog(res.game, state, nodeYes.choices[0].id).state;

    expect(state.status).toBe('finished');
    expect(state.finishInfo?.finalCoordinates).toContain('N 49° 59.580');
  });

  it('handles click commands with inventory checks', () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<Wherigo:WigoCartridge xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:Wherigo="clr-namespace:Urwigo" xmlns:System="clr-namespace:System" xmlns:Actions="clr-namespace:Actions" key="c">
  <Name><System:String>Item Test</System:String></Name>
  <Zones>
    <Wherigo:WigoZone key="z1">
      <Name><System:String>Park</System:String></Name>
      <Visible><System:Boolean>True</System:Boolean></Visible>
      <Active><System:Boolean>True</System:Boolean></Active>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>50</System:Double></Latitude><Longtitude><System:Double>8</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>50</System:Double></Latitude><Longtitude><System:Double>8.01</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>50.01</System:Double></Latitude><Longtitude><System:Double>8.01</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
    </Wherigo:WigoZone>
  </Zones>
  <Items>
    <Wherigo:WigoItem key="i1">
      <Name><System:String>Schlüssel</System:String></Name>
      <Visible><System:Boolean>True</System:Boolean></Visible>
      <ObjectLocation><Wherigo:WigoObjectLocation><Container><Wherigo:WigoZone xsi:nil="true" ref="z1" /></Container></Wherigo:WigoObjectLocation></ObjectLocation>
      <ClickAction>
        <Actions:EventAction>
          <Enabled><System:Boolean>True</System:Boolean></Enabled>
          <Actions>
            <Actions:MoveAction>
              <ItemContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoItem xsi:nil="true" ref="i1" /></Target></Actions:ObjectExpressionAction></ItemContent>
              <ContainerContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoPlayer key="p1" /></Target></Actions:ObjectExpressionAction></ContainerContent>
            </Actions:MoveAction>
          </Actions>
        </Actions:EventAction>
      </ClickAction>
    </Wherigo:WigoItem>
  </Items>
</Wherigo:WigoCartridge>`;
    const res = convertUrwigoXml(xml);
    expect(res.game.items).toHaveLength(1);
    const keyItem = res.game.items[0];
    let state = startGame(res.game);
    expect(state.inventoryItemIds).toEqual([]);
    state = executeCommand(res.game, state, keyItem.id, keyItem.commands[0].id).state;
    expect(state.inventoryItemIds).toEqual([keyItem.id]);
  });

  it('inlines FunctionCallAction, maps TimerStartAction/TimerStopAction, and compiles inZone conditions with inverted else-branches', () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<Wherigo:WigoCartridge xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:Wherigo="clr-namespace:Urwigo" xmlns:System="clr-namespace:System" xmlns:Actions="clr-namespace:Actions" key="c">
  <Name><System:String>NSG Test</System:String></Name>
  <Player><Wherigo:WigoPlayer key="p1"><Identifier><System:String>Player</System:String></Identifier></Wherigo:WigoPlayer></Player>
  <Zones>
    <Wherigo:WigoZone key="nsg1">
      <Name><System:String>NSG1</System:String></Name>
      <Visible><System:Boolean>True</System:Boolean></Visible>
      <Active><System:Boolean>True</System:Boolean></Active>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.98</System:Double></Latitude><Longtitude><System:Double>8.65</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.98</System:Double></Latitude><Longtitude><System:Double>8.66</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.99</System:Double></Latitude><Longtitude><System:Double>8.66</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <EnterAction>
        <Actions:EventAction>
          <Enabled><System:Boolean>True</System:Boolean></Enabled>
          <Actions>
            <Actions:FunctionCallAction>
              <Enabled><System:Boolean>True</System:Boolean></Enabled>
              <FunctionContent>
                <Actions:ObjectExpressionAction>
                  <Target>
                    <Wherigo:WigoFunction key="fn_nsg">
                      <Name><System:String>Warnung</System:String></Name>
                      <CallAction>
                        <Actions:EventAction>
                          <Enabled><System:Boolean>True</System:Boolean></Enabled>
                          <Actions>
                            <Actions:TimerStopAction>
                              <TimerContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoTimer key="t1"><Name><System:String>GPS</System:String></Name><Type><Wherigo:WigoTimerType>Interval</Wherigo:WigoTimerType></Type><Duration><System:Double>10</System:Double></Duration></Wherigo:WigoTimer></Target></Actions:ObjectExpressionAction></TimerContent>
                            </Actions:TimerStopAction>
                          </Actions>
                          <Actions>
                            <Actions:MessageBoxAction>
                              <Text><Actions:ValueExpressionAction><Value><System:String>NSG betreten!</System:String></Value></Actions:ValueExpressionAction></Text>
                            </Actions:MessageBoxAction>
                          </Actions>
                        </Actions:EventAction>
                      </CallAction>
                    </Wherigo:WigoFunction>
                  </Target>
                </Actions:ObjectExpressionAction>
              </FunctionContent>
            </Actions:FunctionCallAction>
          </Actions>
        </Actions:EventAction>
      </EnterAction>
    </Wherigo:WigoZone>
    <Wherigo:WigoZone key="nsg2">
      <Name><System:String>NSG2</System:String></Name>
      <Visible><System:Boolean>True</System:Boolean></Visible>
      <Active><System:Boolean>True</System:Boolean></Active>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.97</System:Double></Latitude><Longtitude><System:Double>8.65</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.97</System:Double></Latitude><Longtitude><System:Double>8.66</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
      <Points><Wherigo:WigoCoordinate><Latitude><System:Double>49.975</System:Double></Latitude><Longtitude><System:Double>8.66</System:Double></Longtitude></Wherigo:WigoCoordinate></Points>
    </Wherigo:WigoZone>
  </Zones>
  <Items>
    <Wherigo:WigoItem key="gps">
      <Name><System:String>GPS</System:String></Name>
      <Visible><System:Boolean>True</System:Boolean></Visible>
      <ObjectLocation><Wherigo:WigoObjectLocation><Container><Wherigo:WigoPlayer xsi:nil="true" ref="p1" /></Container></Wherigo:WigoObjectLocation></ObjectLocation>
      <ClickAction>
        <Actions:EventAction>
          <Enabled><System:Boolean>True</System:Boolean></Enabled>
          <Actions>
            <Actions:IfElseAction>
              <Actions>
                <Actions:IfElseBranchAction>
                  <Condition>
                    <Actions:OrExpressionAction>
                      <Actions>
                        <Actions:ContainsExpressionAction>
                          <Mode><Actions:ContainsExpressionMode>Contains</Actions:ContainsExpressionMode></Mode>
                          <ItemContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoPlayer xsi:nil="true" ref="p1" /></Target></Actions:ObjectExpressionAction></ItemContent>
                          <ContainerContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoZone xsi:nil="true" ref="nsg1" /></Target></Actions:ObjectExpressionAction></ContainerContent>
                        </Actions:ContainsExpressionAction>
                      </Actions>
                      <Actions>
                        <Actions:ContainsExpressionAction>
                          <Mode><Actions:ContainsExpressionMode>Contains</Actions:ContainsExpressionMode></Mode>
                          <ItemContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoPlayer xsi:nil="true" ref="p1" /></Target></Actions:ObjectExpressionAction></ItemContent>
                          <ContainerContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoZone xsi:nil="true" ref="nsg2" /></Target></Actions:ObjectExpressionAction></ContainerContent>
                        </Actions:ContainsExpressionAction>
                      </Actions>
                    </Actions:OrExpressionAction>
                  </Condition>
                  <Actions>
                    <Actions:FunctionCallAction>
                      <FunctionContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoFunction xsi:nil="true" ref="fn_nsg" /></Target></Actions:ObjectExpressionAction></FunctionContent>
                    </Actions:FunctionCallAction>
                  </Actions>
                </Actions:IfElseBranchAction>
              </Actions>
              <Actions>
                <Actions:IfElseBranchAction>
                  <Condition><Actions:IExpressionAction xsi:nil="true" /></Condition>
                  <Actions>
                    <Actions:TimerStartAction>
                      <TimerContent><Actions:ObjectExpressionAction><Target><Wherigo:WigoTimer xsi:nil="true" ref="t1" /></Target></Actions:ObjectExpressionAction></TimerContent>
                    </Actions:TimerStartAction>
                  </Actions>
                </Actions:IfElseBranchAction>
              </Actions>
            </Actions:IfElseAction>
          </Actions>
        </Actions:EventAction>
      </ClickAction>
    </Wherigo:WigoItem>
  </Items>
</Wherigo:WigoCartridge>`;

    const res = convertUrwigoXml(xml);
    expect(res.report.warnings.some((w) => w.includes('FunctionCallAction'))).toBe(false);
    expect(res.report.warnings.some((w) => w.includes('TimerStartAction'))).toBe(false);
    expect(res.report.warnings.some((w) => w.includes('TimerStopAction'))).toBe(false);

    const enterRule = res.game.rules.find((r) => r.trigger.type === 'onZoneEnter');
    expect(enterRule).toBeDefined();
    expect(enterRule!.actions.map((a) => a.type)).toEqual(['controlTimer', 'showMessage']);
    expect(enterRule!.actions[0]).toMatchObject({ type: 'controlTimer', command: 'stop' });

    const cmdRules = res.game.rules.filter((r) => r.trigger.type === 'onCommand');
    expect(cmdRules).toHaveLength(2);
    expect(cmdRules[0].conditionMode).toBe('any');
    expect(cmdRules[0].conditions).toMatchObject([
      { type: 'inZone', negated: false },
      { type: 'inZone', negated: false },
    ]);
    expect(cmdRules[1].conditionMode).toBe('all');
    expect(cmdRules[1].conditions).toMatchObject([
      { type: 'inZone', negated: true },
      { type: 'inZone', negated: true },
    ]);
    expect(cmdRules[1].actions[0]).toMatchObject({ type: 'controlTimer', command: 'start' });
  });
});
