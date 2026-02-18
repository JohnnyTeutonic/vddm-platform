exports.up = function(knex) {
  return knex.schema.createTable('defense_entries', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('paper_id').references('id').inTable('papers').onDelete('CASCADE');
    table.string('objection_category', 50).notNullable(); // philosophical, methodological, empirical, etc.
    table.specificType('objection_keywords', 'text[]');
    table.text('objection_text').notNullable();
    table.text('response_text').notNullable();
    table.float('confidence_level').notNullable().checkBetween([0, 1]);
    table.jsonb('supporting_evidence').defaultTo('[]');
    table.specificType('related_entries', 'uuid[]');
    table.specificType('embedding_vector', 'vector(1536)'); // For pgvector extension
    table.timestamps(true, true);
    
    // Indexes
    table.index(['paper_id']);
    table.index(['objection_category']);
    table.index(['confidence_level']);
    table.index(['created_at']);
    
    // Full-text search indexes
    table.index(knex.raw('to_tsvector(\'english\', objection_text)'), 'objection_text_fts', 'gin');
    table.index(knex.raw('to_tsvector(\'english\', response_text)'), 'response_text_fts', 'gin');
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('defense_entries');
};
