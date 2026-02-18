exports.up = function(knex) {
  return knex.schema.createTable('query_logs', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('paper_id').references('id').inTable('papers').onDelete('SET NULL');
    table.text('query_text').notNullable();
    table.integer('results_count').notNullable();
    table.integer('response_time_ms').notNullable();
    table.float('avg_relevance_score');
    table.uuid('user_id'); // Optional user tracking
    table.string('session_id');
    table.string('ip_address');
    table.string('user_agent');
    table.jsonb('filters_applied');
    table.timestamps(true, true);
    
    // Indexes
    table.index(['paper_id']);
    table.index(['user_id']);
    table.index(['session_id']);
    table.index(['created_at']);
    table.index(['response_time_ms']);
    
    // Full-text search on queries
    table.index(knex.raw('to_tsvector(\'english\', query_text)'), 'query_text_fts', 'gin');
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('query_logs');
};
