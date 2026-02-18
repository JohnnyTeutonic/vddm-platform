/**
 * PDF Ingestion Database Schema
 * Tables for storing PDF processing results, vulnerabilities, and citations
 */

exports.up = function(knex) {
  return Promise.all([
    
    // Add columns to existing papers table for PDF ingestion
    knex.schema.alterTable('papers', function(table) {
      table.string('import_source').nullable(); // 'pdf_ingestion', 'manual', etc.
      table.json('metadata').nullable(); // Extended metadata from PDF processing
    }),

    // Paper vulnerabilities detected during ingestion
    knex.schema.createTable('paper_vulnerabilities', function(table) {
      table.increments('id').primary();
      table.integer('paper_id').unsigned().references('id').inTable('papers').onDelete('CASCADE');
      table.string('type', 50).notNullable(); // vulnerability type
      table.text('description').notNullable();
      table.enum('severity', ['low', 'medium', 'high']).defaultTo('medium');
      table.json('location').nullable(); // section, position, context
      table.json('recommendations').nullable(); // array of recommendations
      table.boolean('auto_detected').defaultTo(false);
      table.boolean('resolved').defaultTo(false);
      table.text('resolution_notes').nullable();
      table.timestamps(true, true);
      
      table.index(['paper_id', 'type']);
      table.index(['severity', 'resolved']);
    }),

    // Citations extracted from papers
    knex.schema.createTable('paper_citations', function(table) {
      table.increments('id').primary();
      table.integer('paper_id').unsigned().references('id').inTable('papers').onDelete('CASCADE');
      table.enum('type', ['doi', 'arxiv', 'pmid', 'isbn', 'url']).notNullable();
      table.string('value', 500).notNullable(); // citation identifier
      table.text('context').nullable(); // surrounding text context
      table.integer('position').nullable(); // position in original text
      table.boolean('verified').defaultTo(false);
      table.json('metadata').nullable(); // additional citation metadata
      table.timestamps(true, true);
      
      table.index(['paper_id', 'type']);
      table.index(['type', 'value']);
    }),

    // PDF processing jobs (for future async processing)
    knex.schema.createTable('pdf_processing_jobs', function(table) {
      table.increments('id').primary();
      table.string('job_id', 100).unique().notNullable();
      table.integer('user_id').unsigned().nullable();
      table.string('filename').notNullable();
      table.string('original_filename').notNullable();
      table.enum('status', ['pending', 'processing', 'completed', 'failed']).defaultTo('pending');
      table.json('options').nullable(); // processing options
      table.json('result').nullable(); // processing result
      table.text('error_message').nullable();
      table.integer('progress_percentage').defaultTo(0);
      table.timestamp('started_at').nullable();
      table.timestamp('completed_at').nullable();
      table.timestamps(true, true);
      
      table.index(['job_id']);
      table.index(['user_id', 'status']);
      table.index(['status', 'created_at']);
    }),

    // Academic structure analysis results
    knex.schema.createTable('paper_structure_analysis', function(table) {
      table.increments('id').primary();
      table.integer('paper_id').unsigned().references('id').inTable('papers').onDelete('CASCADE');
      table.json('sections').notNullable(); // detected sections and content
      table.json('hierarchy').nullable(); // section order/hierarchy
      table.integer('total_words').nullable();
      table.integer('total_characters').nullable();
      table.integer('total_sections').nullable();
      table.decimal('readability_score', 5, 2).nullable();
      table.json('processing_metadata').nullable();
      table.timestamps(true, true);
      
      table.index(['paper_id']);
    }),

    // Automated defense matrix generation tracking
    knex.schema.createTable('automated_defense_generation', function(table) {
      table.increments('id').primary();
      table.integer('paper_id').unsigned().references('id').inTable('papers').onDelete('CASCADE');
      table.integer('total_defenses_generated').defaultTo(0);
      table.json('defense_categories').nullable(); // categories of generated defenses
      table.json('vulnerability_coverage').nullable(); // which vulnerabilities were addressed
      table.decimal('confidence_score', 3, 2).nullable(); // overall confidence in generated defenses
      table.boolean('human_reviewed').defaultTo(false);
      table.text('review_notes').nullable();
      table.timestamps(true, true);
      
      table.index(['paper_id']);
      table.index(['human_reviewed']);
    })
  ]);
};

exports.down = function(knex) {
  return Promise.all([
    knex.schema.dropTableIfExists('automated_defense_generation'),
    knex.schema.dropTableIfExists('paper_structure_analysis'),
    knex.schema.dropTableIfExists('pdf_processing_jobs'),
    knex.schema.dropTableIfExists('paper_citations'),
    knex.schema.dropTableIfExists('paper_vulnerabilities'),
    
    // Remove added columns from papers table
    knex.schema.alterTable('papers', function(table) {
      table.dropColumn('import_source');
      table.dropColumn('metadata');
    })
  ]);
};
