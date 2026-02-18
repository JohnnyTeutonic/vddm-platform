exports.up = function(knex) {
  return knex.schema.createTable('papers', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('doi', 255).unique().notNullable();
    table.text('title').notNullable();
    table.jsonb('authors').notNullable();
    table.text('abstract');
    table.string('defense_matrix_url');
    table.integer('total_defenses').defaultTo(0);
    table.jsonb('coverage_categories').defaultTo('[]');
    table.jsonb('adversarial_testing_metadata');
    table.string('status').defaultTo('draft'); // draft, published, archived
    table.uuid('created_by');
    table.timestamps(true, true);
    
    // Indexes
    table.index(['doi']);
    table.index(['status']);
    table.index(['created_by']);
    table.index(['created_at']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('papers');
};
