/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  return knex.schema.createTable('validation_results', function(table) {
    table.uuid('id').primary();
    table.uuid('paper_id').notNullable();
    table.integer('overall_score').notNullable(); // 0-100 validation score
    table.json('validation_data').notNullable(); // Complete validation results
    table.uuid('created_by').nullable(); // User who requested validation
    table.timestamps(true, true);
    
    // Foreign key constraints
    table.foreign('paper_id').references('id').inTable('papers').onDelete('CASCADE');
    table.foreign('created_by').references('id').inTable('users').onDelete('SET NULL');
    
    // Indexes for performance
    table.index('paper_id');
    table.index('overall_score');
    table.index('created_at');
    table.index(['paper_id', 'created_at']);
    table.index(['overall_score', 'created_at']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema.dropTable('validation_results');
};
