<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('booking_calendars', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('game_id', 64)->nullable();
            $table->foreign('game_id')->references('id')->on('games')->nullOnDelete();
            $table->string('slug', 140)->unique();
            $table->string('title', 200);
            $table->string('gc_code', 32)->default('');
            $table->text('description')->default('');
            $table->string('meeting_point', 300)->default('');
            $table->string('timezone', 64)->default('Europe/Berlin');
            $table->string('status', 20)->default('active')->index();
            $table->text('maintenance_note')->default('');
            $table->unsignedSmallInteger('slot_duration_minutes')->default(60);
            $table->unsignedSmallInteger('buffer_minutes')->default(0);
            $table->unsignedTinyInteger('max_teams_per_slot')->default(1);
            $table->unsignedTinyInteger('max_persons_per_team')->default(6);
            $table->unsignedSmallInteger('min_lead_hours')->default(2);
            $table->unsignedSmallInteger('max_advance_days')->default(30);
            $table->text('schedule_json');
            $table->string('start_code_mode', 20)->default('per_booking');
            $table->string('fixed_start_code', 64)->default('');
            $table->string('start_code_prefix', 16)->default('CB');
            $table->string('start_code_delivery', 20)->default('immediate');
            $table->unsignedSmallInteger('start_code_hours_before')->default(2);
            $table->boolean('require_email_confirm')->default(true);
            $table->unsignedSmallInteger('pending_expire_minutes')->default(30);
            $table->unsignedSmallInteger('reminder_hours_before')->default(24);
            $table->unsignedSmallInteger('retention_days')->default(30);
            $table->timestamps();
        });

        Schema::create('bookings', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('calendar_id', 64);
            $table->foreign('calendar_id')->references('id')->on('booking_calendars')->cascadeOnDelete();
            $table->string('slot_date', 10)->index();
            $table->string('slot_time', 5);
            $table->timestamp('slot_start_at')->index();
            $table->timestamp('slot_end_at');
            $table->string('status', 20)->default('pending')->index();
            $table->string('player_name', 120);
            $table->string('player_email', 190)->default('');
            $table->unsignedTinyInteger('team_size')->default(2);
            $table->string('note', 500)->default('');
            $table->string('locale', 5)->default('de');
            $table->string('start_code', 64)->nullable();
            $table->string('confirm_token', 64)->nullable()->unique();
            $table->string('manage_token', 64)->unique();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('reminder_sent_at')->nullable();
            $table->timestamp('start_code_sent_at')->nullable();
            $table->timestamp('anonymized_at')->nullable();
            $table->timestamps();

            $table->index(['calendar_id', 'slot_date', 'slot_time', 'status'], 'bookings_slot_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bookings');
        Schema::dropIfExists('booking_calendars');
    }
};
