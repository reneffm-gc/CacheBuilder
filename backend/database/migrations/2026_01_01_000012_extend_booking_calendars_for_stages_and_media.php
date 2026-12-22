<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('booking_calendars', function (Blueprint $table) {
            $table->boolean('booking_enabled')->default(true)->after('status');
            $table->text('custom_texts_json')->nullable()->after('maintenance_note');
            $table->text('email_templates_json')->nullable()->after('custom_texts_json');
            $table->string('background_media_id', 64)->nullable()->after('email_templates_json');
            $table->text('open_access_json')->nullable()->after('background_media_id');
        });

        Schema::create('calendar_media_files', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('calendar_id', 64);
            $table->foreign('calendar_id')->references('id')->on('booking_calendars')->cascadeOnDelete();
            $table->string('kind', 16);
            $table->string('label', 200);
            $table->string('mime_type', 100);
            $table->string('original_name', 255);
            $table->string('storage_path', 500);
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->timestamps();

            $table->index(['calendar_id', 'kind']);
        });

        Schema::create('calendar_stages', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('calendar_id', 64);
            $table->foreign('calendar_id')->references('id')->on('booking_calendars')->cascadeOnDelete();
            $table->string('stage_type', 20)->default('waypoint');
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->string('title', 200);
            $table->text('body')->default('');
            $table->text('spoiler_text')->default('');
            $table->string('qr_token', 32)->unique();
            $table->string('activation_code', 64)->default('');
            $table->boolean('code_case_sensitive')->default(false);
            $table->boolean('require_access_code')->default(false);
            $table->string('background_media_id', 64)->nullable();
            $table->string('audio_media_id', 64)->nullable();
            $table->unsignedInteger('views_count')->default(0);
            $table->timestamps();

            $table->index(['calendar_id', 'sort_order']);
            $table->index(['calendar_id', 'activation_code']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calendar_stages');
        Schema::dropIfExists('calendar_media_files');

        Schema::table('booking_calendars', function (Blueprint $table) {
            $table->dropColumn([
                'booking_enabled',
                'custom_texts_json',
                'email_templates_json',
                'background_media_id',
                'open_access_json',
            ]);
        });
    }
};
