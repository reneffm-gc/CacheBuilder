<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('games', function (Blueprint $table) {
            $table->unsignedInteger('starts_count')->default(0)->after('definition_json');
            $table->unsignedInteger('completions_count')->default(0)->after('starts_count');
        });

        Schema::create('game_completions', function (Blueprint $table) {
            $table->id();
            $table->string('game_id', 64);
            $table->string('completion_code', 32)->nullable();
            $table->unsignedInteger('duration_seconds')->nullable();
            $table->timestamp('completed_at')->useCurrent();

            $table->foreign('game_id')->references('id')->on('games')->onDelete('cascade');
            $table->index(['game_id', 'completed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('game_completions');

        Schema::table('games', function (Blueprint $table) {
            $table->dropColumn(['starts_count', 'completions_count']);
        });
    }
};
