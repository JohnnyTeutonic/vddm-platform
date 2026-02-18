/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  return knex.schema.createTable('adversarial_critiques', function(table) {
    table.uuid('id').primary();
    table.uuid('paper_id').notNullable();
    table.string('critique_type').notNullable(); // 'comprehensive' or 'targeted'
    table.json('focus_areas').nullable(); // For targeted critiques
    table.json('critique_data').notNullable(); // The actual critique results
    table.uuid('created_by').nullable(); // User who requested the critique
    table.timestamps(true, true);
    
    // Foreign key constraints
    table.foreign('paper_id').references('id').inTable('papers').onDelete('CASCADE');
    table.foreign('created_by').references('id').inTable('users').onDelete('SET NULL');
    
    // Indexes for performance
    table.index('paper_id');
    table.index('critique_type');
    table.index('created_at');
    table.index(['paper_id', 'created_at']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema.dropTable('adversarial_critiques');
};
