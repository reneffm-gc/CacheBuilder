<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('site_daily_stats', function (Blueprint $table) {
            $table->date('visit_date')->primary();
            $table->unsignedInteger('pageviews')->default(0);
            $table->unsignedInteger('unique_visitors')->default(0);
        });

        Schema::create('site_dimension_stats', function (Blueprint $table) {
            $table->id();
            $table->date('visit_date');
            $table->string('dimension', 24);
            $table->string('value', 120);
            $table->unsignedInteger('pageviews')->default(0);
            $table->unsignedInteger('unique_visitors')->default(0);

            $table->unique(['visit_date', 'dimension', 'value']);
            $table->index(['dimension', 'visit_date']);
        });

        // Kurzlebige, gesalzene Tages-Hashes (keine Klartext-IPs, nach 2 Tagen bereinigt)
        Schema::create('site_daily_visitors', function (Blueprint $table) {
            $table->date('visit_date');
            $table->string('visitor_hash', 64);

            $table->primary(['visit_date', 'visitor_hash']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('site_daily_visitors');
        Schema::dropIfExists('site_dimension_stats');
        Schema::dropIfExists('site_daily_stats');
    }
};
