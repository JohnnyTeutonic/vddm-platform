/**
 * Journal Submission Integration Schema
 * Tables for tracking journal submissions and API integrations
 */

exports.up = function(knex) {
  return Promise.all([
    
    // Journal submission tracking
    knex.schema.createTable('journal_submissions', function(table) {
      table.increments('id').primary();
      table.integer('paper_id').unsigned().references('id').inTable('papers').onDelete('CASCADE');
      table.string('journal_id', 100).notNullable(); // journal identifier
      table.string('submission_id', 200).nullable(); // journal's submission ID
      table.enum('status', [
        'preparing', 
        'submitted', 
        'under_review', 
        'revision_requested', 
        'accepted', 
        'rejected', 
        'withdrawn'
      ]).defaultTo('preparing');
      table.json('submission_data').nullable(); // complete submission package
      table.json('api_response').nullable(); // journal API response
      table.text('tracking_url').nullable();
      table.string('estimated_review_time', 50).nullable();
      table.timestamp('submitted_at').nullable();
      table.timestamp('decision_at').nullable();
      table.text('decision_notes').nullable();
      table.timestamps(true, true);
      
      table.index(['paper_id', 'journal_id']);
      table.index(['status', 'submitted_at']);
      table.index(['journal_id', 'status']);
    }),

    // Journal configurations and API settings
    knex.schema.createTable('journal_configurations', function(table) {
      table.increments('id').primary();
      table.string('journal_id', 100).unique().notNullable();
      table.string('journal_name').notNullable();
      table.string('publisher', 100).notNullable();
      table.string('api_base_url').nullable();
      table.string('submission_endpoint').nullable();
      table.boolean('api_enabled').defaultTo(false);
      table.json('requirements').nullable(); // word limits, format requirements, etc.
      table.json('templates').nullable(); // LaTeX templates and citation styles
      table.json('api_config').nullable(); // API keys, headers, etc.
      table.boolean('vddm_required').defaultTo(false);
      table.string('vddm_format', 50).nullable(); // appendix, supplementary, etc.
      table.boolean('active').defaultTo(true);
      table.timestamps(true, true);
      
      table.index(['publisher', 'active']);
      table.index(['vddm_required']);
    }),

    // Submission review tracking
    knex.schema.createTable('submission_reviews', function(table) {
      table.increments('id').primary();
      table.integer('submission_id').unsigned().references('id').inTable('journal_submissions').onDelete('CASCADE');
      table.string('reviewer_id', 100).nullable();
      table.enum('review_type', ['peer_review', 'editorial_review', 'technical_review']).notNullable();
      table.enum('status', ['assigned', 'in_progress', 'completed', 'declined']).defaultTo('assigned');
      table.text('review_comments').nullable();
      table.json('review_scores').nullable(); // structured scoring data
      table.enum('recommendation', ['accept', 'minor_revision', 'major_revision', 'reject']).nullable();
      table.boolean('vddm_acknowledged').defaultTo(false);
      table.text('vddm_feedback').nullable(); // reviewer feedback on defense matrix
      table.timestamp('assigned_at').nullable();
      table.timestamp('completed_at').nullable();
      table.timestamps(true, true);
      
      table.index(['submission_id', 'status']);
      table.index(['review_type', 'status']);
    }),

    // Submission files and attachments
    knex.schema.createTable('submission_files', function(table) {
      table.increments('id').primary();
      table.integer('submission_id').unsigned().references('id').inTable('journal_submissions').onDelete('CASCADE');
      table.enum('file_type', [
        'manuscript', 
        'defense_matrix', 
        'cover_letter', 
        'supplementary', 
        'figures', 
        'data'
      ]).notNullable();
      table.string('filename').notNullable();
      table.string('original_filename').notNullable();
      table.string('file_path').notNullable();
      table.string('mime_type', 100).nullable();
      table.integer('file_size').nullable(); // bytes
      table.text('description').nullable();
      table.json('metadata').nullable(); // file-specific metadata
      table.timestamps(true, true);
      
      table.index(['submission_id', 'file_type']);
    }),

    // API integration logs
    knex.schema.createTable('journal_api_logs', function(table) {
      table.increments('id').primary();
      table.integer('submission_id').unsigned().nullable().references('id').inTable('journal_submissions').onDelete('SET NULL');
      table.string('journal_id', 100).notNullable();
      table.string('api_endpoint').notNullable();
      table.enum('method', ['GET', 'POST', 'PUT', 'DELETE']).notNullable();
      table.json('request_data').nullable();
      table.json('response_data').nullable();
      table.integer('status_code').nullable();
      table.text('error_message').nullable();
      table.integer('response_time_ms').nullable();
      table.boolean('success').defaultTo(false);
      table.timestamps(true, true);
      
      table.index(['journal_id', 'success']);
      table.index(['created_at']);
    })
  ]);
};

exports.down = function(knex) {
  return Promise.all([
    knex.schema.dropTableIfExists('journal_api_logs'),
    knex.schema.dropTableIfExists('submission_files'),
    knex.schema.dropTableIfExists('submission_reviews'),
    knex.schema.dropTableIfExists('journal_configurations'),
    knex.schema.dropTableIfExists('journal_submissions')
  ]);
};
