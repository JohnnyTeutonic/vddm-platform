exports.up = function(knex) {
  return knex.schema.createTable('users', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('email', 255).unique().notNullable();
    table.string('password_hash').notNullable();
    table.string('first_name', 100);
    table.string('last_name', 100);
    table.string('institution');
    table.string('orcid_id', 19); // ORCID format: 0000-0000-0000-0000
    table.string('role').defaultTo('researcher'); // researcher, reviewer, admin
    table.boolean('email_verified').defaultTo(false);
    table.string('email_verification_token');
    table.timestamp('email_verified_at');
    table.string('password_reset_token');
    table.timestamp('password_reset_expires');
    table.jsonb('preferences').defaultTo('{}');
    table.boolean('is_active').defaultTo(true);
    table.timestamp('last_login');
    table.timestamps(true, true);
    
    // Indexes
    table.index(['email']);
    table.index(['orcid_id']);
    table.index(['role']);
    table.index(['is_active']);
    table.index(['created_at']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('users');
};
