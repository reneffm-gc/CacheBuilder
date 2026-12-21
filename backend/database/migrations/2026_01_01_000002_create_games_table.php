<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('games', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('slug', 140)->unique();
            $table->string('title', 200);
            $table->text('description')->default('');
            $table->string('status', 20)->default('draft')->index();
            $table->unsignedSmallInteger('schema_version')->default(1);
            $table->longText('definition_json');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('games');
    }
};
