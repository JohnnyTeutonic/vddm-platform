/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  return knex.schema
    // Add unique constraints and foreign keys
    .alterTable('papers', function(table) {
      table.unique('doi');
    })
    .alterTable('defense_entries', function(table) {
      table.foreign('paper_id').references('papers.id').onDelete('CASCADE');
    })
    .alterTable('adversarial_critiques', function(table) {
      table.foreign('paper_id').references('papers.id').onDelete('CASCADE');
    })
    // Add performance indexes
    .raw('CREATE INDEX IF NOT EXISTS idx_papers_doi ON papers(doi)')
    .raw('CREATE INDEX IF NOT EXISTS idx_defense_entries_paper_id ON defense_entries(paper_id)')
    .raw('CREATE INDEX IF NOT EXISTS idx_adversarial_critiques_paper_id ON adversarial_critiques(paper_id)')
    .raw('CREATE INDEX IF NOT EXISTS idx_defense_entries_created_at ON defense_entries(created_at DESC)')
    .raw('CREATE INDEX IF NOT EXISTS idx_adversarial_critiques_created_at ON adversarial_critiques(created_at DESC)');
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema
    .alterTable('papers', function(table) {
      table.dropUnique('doi');
    })
    .alterTable('defense_entries', function(table) {
      table.dropForeign('paper_id');
    })
    .alterTable('adversarial_critiques', function(table) {
      table.dropForeign('paper_id');
    })
    .raw('DROP INDEX IF EXISTS idx_papers_doi')
    .raw('DROP INDEX IF EXISTS idx_defense_entries_paper_id')
    .raw('DROP INDEX IF EXISTS idx_adversarial_critiques_paper_id')
    .raw('DROP INDEX IF EXISTS idx_defense_entries_created_at')
    .raw('DROP INDEX IF EXISTS idx_adversarial_critiques_created_at');
};
