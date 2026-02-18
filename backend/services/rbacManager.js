const db = require('../database/connection');
const logger = require('./logger');

/**
 * Role-Based Access Control (RBAC) Manager
 * Handles permissions, roles, and access control for multi-institutional deployment
 */
class RBACManager {
  constructor() {
    // Define system permissions
    this.permissions = {
      // Research operations
      'research:read': 'View research papers and critiques',
      'research:write': 'Submit research papers for critique',
      'research:delete': 'Delete research papers',
      'research:moderate': 'Moderate research submissions',
      
      // Critique operations
      'critique:read': 'View critiques and assessments',
      'critique:write': 'Submit critiques and reviews',
      'critique:moderate': 'Moderate critique quality',
      'critique:admin': 'Manage critique engine settings',
      
      // Organization management
      'org:read': 'View organization information',
      'org:write': 'Modify organization settings',
      'org:admin': 'Full organization administration',
      'org:billing': 'Manage billing and subscriptions',
      
      // User management
      'user:read': 'View user profiles',
      'user:write': 'Modify user information',
      'user:admin': 'Manage users and roles',
      'user:impersonate': 'Impersonate other users',
      
      // API and integration
      'api:read': 'Use read-only API endpoints',
      'api:write': 'Use write API endpoints',
      'api:admin': 'Manage API keys and settings',
      
      // Analytics and reporting
      'analytics:read': 'View analytics and reports',
      'analytics:export': 'Export analytics data',
      
      // System administration
      'system:read': 'View system status and logs',
      'system:admin': 'System administration',
      'system:consensus': 'Participate in distributed consensus',
      
      // Collaboration features
      'collab:read': 'View collaborative documents',
      'collab:write': 'Edit collaborative documents',
      'collab:admin': 'Manage collaboration settings'
    };

    // Define default roles
    this.defaultRoles = {
      'student': {
        name: 'Student',
        description: 'Undergraduate/graduate student',
        permissions: ['research:read', 'critique:read', 'api:read']
      },
      'researcher': {
        name: 'Researcher',
        description: 'Research faculty or postdoc',
        permissions: [
          'research:read', 'research:write',
          'critique:read', 'critique:write',
          'collab:read', 'collab:write',
          'api:read', 'api:write',
          'analytics:read'
        ]
      },
      'reviewer': {
        name: 'Peer Reviewer',
        description: 'Designated peer reviewer',
        permissions: [
          'research:read', 'research:write',
          'critique:read', 'critique:write', 'critique:moderate',
          'collab:read', 'collab:write',
          'api:read', 'api:write',
          'analytics:read'
        ]
      },
      'department_admin': {
        name: 'Department Administrator',
        description: 'Department-level administrator',
        permissions: [
          'research:read', 'research:write', 'research:moderate',
          'critique:read', 'critique:write', 'critique:moderate',
          'user:read', 'user:write',
          'collab:read', 'collab:write', 'collab:admin',
          'api:read', 'api:write',
          'analytics:read', 'analytics:export'
        ]
      },
      'institutional_admin': {
        name: 'Institutional Administrator',
        description: 'Institution-level administrator',
        permissions: [
          'research:read', 'research:write', 'research:moderate', 'research:delete',
          'critique:read', 'critique:write', 'critique:moderate', 'critique:admin',
          'org:read', 'org:write', 'org:admin',
          'user:read', 'user:write', 'user:admin',
          'api:read', 'api:write', 'api:admin',
          'collab:read', 'collab:write', 'collab:admin',
          'analytics:read', 'analytics:export',
          'system:read', 'system:consensus'
        ]
      },
      'system_admin': {
        name: 'System Administrator',
        description: 'Full system administrator',
        permissions: Object.keys(this.permissions)
      }
    };
  }

  /**
   * Initialize RBAC system with default roles
   */
  async initialize() {
    try {
      // Create permissions table entries
      for (const [key, description] of Object.entries(this.permissions)) {
        await db('permissions').insert({
          name: key,
          description,
          created_at: new Date()
        }).onConflict('name').ignore();
      }

      // Create default roles
      for (const [key, roleData] of Object.entries(this.defaultRoles)) {
        const [roleId] = await db('roles').insert({
          name: key,
          display_name: roleData.name,
          description: roleData.description,
          is_system_role: true,
          created_at: new Date()
        }).onConflict('name').ignore().returning('id');

        if (roleId) {
          // Add permissions to role
          const permissionIds = await db('permissions')
            .whereIn('name', roleData.permissions)
            .select('id');

          const rolePermissions = permissionIds.map(p => ({
            role_id: roleId,
            permission_id: p.id,
            created_at: new Date()
          }));

          await db('role_permissions').insert(rolePermissions).onConflict().ignore();
        }
      }

      logger.info('RBAC system initialized with default roles and permissions');
      
    } catch (error) {
      logger.error('Failed to initialize RBAC system:', error);
      throw error;
    }
  }

  /**
   * Check if user has specific permission
   */
  async hasPermission(userId, permission) {
    try {
      const result = await db('user_roles')
        .join('role_permissions', 'user_roles.role_id', 'role_permissions.role_id')
        .join('permissions', 'role_permissions.permission_id', 'permissions.id')
        .join('roles', 'user_roles.role_id', 'roles.id')
        .where({
          'user_roles.user_id': userId,
          'permissions.name': permission,
          'roles.is_active': true
        })
        .where(function() {
          this.whereNull('user_roles.expires_at')
            .orWhere('user_roles.expires_at', '>', new Date());
        })
        .first();

      return !!result;
      
    } catch (error) {
      logger.error('Permission check failed:', error);
      return false;
    }
  }

  /**
   * Check if user has any of the specified permissions
   */
  async hasAnyPermission(userId, permissions) {
    try {
      const result = await db('user_roles')
        .join('role_permissions', 'user_roles.role_id', 'role_permissions.role_id')
        .join('permissions', 'role_permissions.permission_id', 'permissions.id')
        .join('roles', 'user_roles.role_id', 'roles.id')
        .where({
          'user_roles.user_id': userId,
          'roles.is_active': true
        })
        .whereIn('permissions.name', permissions)
        .where(function() {
          this.whereNull('user_roles.expires_at')
            .orWhere('user_roles.expires_at', '>', new Date());
        })
        .first();

      return !!result;
      
    } catch (error) {
      logger.error('Permission check failed:', error);
      return false;
    }
  }

  /**
   * Get all permissions for a user
   */
  async getUserPermissions(userId) {
    try {
      const permissions = await db('user_roles')
        .join('role_permissions', 'user_roles.role_id', 'role_permissions.role_id')
        .join('permissions', 'role_permissions.permission_id', 'permissions.id')
        .join('roles', 'user_roles.role_id', 'roles.id')
        .where({
          'user_roles.user_id': userId,
          'roles.is_active': true
        })
        .where(function() {
          this.whereNull('user_roles.expires_at')
            .orWhere('user_roles.expires_at', '>', new Date());
        })
        .select('permissions.name', 'permissions.description')
        .distinct();

      return permissions.map(p => p.name);
      
    } catch (error) {
      logger.error('Failed to get user permissions:', error);
      return [];
    }
  }

  /**
   * Assign role to user
   */
  async assignRole(userId, roleName, options = {}) {
    try {
      const role = await db('roles').where({ name: roleName }).first();
      
      if (!role) {
        throw new Error(`Role '${roleName}' not found`);
      }

      await db('user_roles').insert({
        user_id: userId,
        role_id: role.id,
        assigned_by: options.assignedBy || null,
        expires_at: options.expiresAt || null,
        created_at: new Date()
      });

      logger.info(`Role '${roleName}' assigned to user ${userId}`);
      
    } catch (error) {
      logger.error('Failed to assign role:', error);
      throw error;
    }
  }

  /**
   * Remove role from user
   */
  async removeRole(userId, roleName) {
    try {
      const role = await db('roles').where({ name: roleName }).first();
      
      if (!role) {
        throw new Error(`Role '${roleName}' not found`);
      }

      await db('user_roles')
        .where({ user_id: userId, role_id: role.id })
        .delete();

      logger.info(`Role '${roleName}' removed from user ${userId}`);
      
    } catch (error) {
      logger.error('Failed to remove role:', error);
      throw error;
    }
  }

  /**
   * Create custom role
   */
  async createRole(name, displayName, description, permissions, organizationId = null) {
    try {
      const [roleId] = await db('roles').insert({
        name,
        display_name: displayName,
        description,
        organization_id: organizationId,
        is_system_role: false,
        is_active: true,
        created_at: new Date()
      }).returning('id');

      // Add permissions to role
      if (permissions && permissions.length > 0) {
        const permissionIds = await db('permissions')
          .whereIn('name', permissions)
          .select('id');

        const rolePermissions = permissionIds.map(p => ({
          role_id: roleId,
          permission_id: p.id,
          created_at: new Date()
        }));

        await db('role_permissions').insert(rolePermissions);
      }

      logger.info(`Custom role '${name}' created with ID ${roleId}`);
      return roleId;
      
    } catch (error) {
      logger.error('Failed to create role:', error);
      throw error;
    }
  }

  /**
   * Middleware for permission checking
   */
  requirePermission(permission) {
    return async (req, res, next) => {
      try {
        if (!req.user) {
          return res.status(401).json({
            error: 'Authentication required'
          });
        }

        const hasPermission = await this.hasPermission(req.user.id, permission);
        
        if (!hasPermission) {
          logger.warn(`User ${req.user.id} denied access to ${permission}`);
          return res.status(403).json({
            error: 'Insufficient permissions',
            required: permission
          });
        }

        next();
        
      } catch (error) {
        logger.error('Permission middleware error:', error);
        return res.status(500).json({
          error: 'Authorization service error'
        });
      }
    };
  }

  /**
   * Middleware for checking any of multiple permissions
   */
  requireAnyPermission(permissions) {
    return async (req, res, next) => {
      try {
        if (!req.user) {
          return res.status(401).json({
            error: 'Authentication required'
          });
        }

        const hasPermission = await this.hasAnyPermission(req.user.id, permissions);
        
        if (!hasPermission) {
          logger.warn(`User ${req.user.id} denied access, requires one of: ${permissions.join(', ')}`);
          return res.status(403).json({
            error: 'Insufficient permissions',
            required: permissions
          });
        }

        next();
        
      } catch (error) {
        logger.error('Permission middleware error:', error);
        return res.status(500).json({
          error: 'Authorization service error'
        });
      }
    };
  }

  /**
   * Get role hierarchy for organization
   */
  async getOrganizationRoles(organizationId) {
    try {
      const roles = await db('roles')
        .leftJoin('role_permissions', 'roles.id', 'role_permissions.role_id')
        .leftJoin('permissions', 'role_permissions.permission_id', 'permissions.id')
        .where(function() {
          this.where('roles.organization_id', organizationId)
            .orWhere('roles.is_system_role', true);
        })
        .where('roles.is_active', true)
        .select(
          'roles.id', 'roles.name', 'roles.display_name', 'roles.description',
          'roles.is_system_role', 'permissions.name as permission_name'
        );

      // Group permissions by role
      const roleMap = {};
      roles.forEach(row => {
        if (!roleMap[row.id]) {
          roleMap[row.id] = {
            id: row.id,
            name: row.name,
            displayName: row.display_name,
            description: row.description,
            isSystemRole: row.is_system_role,
            permissions: []
          };
        }
        if (row.permission_name) {
          roleMap[row.id].permissions.push(row.permission_name);
        }
      });

      return Object.values(roleMap);
      
    } catch (error) {
      logger.error('Failed to get organization roles:', error);
      throw error;
    }
  }
}

module.exports = RBACManager;
