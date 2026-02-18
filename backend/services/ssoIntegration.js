const saml2 = require('saml2-js');
const jwt = require('jsonwebtoken');
const db = require('../database/connection');
const logger = require('./logger');

/**
 * Single Sign-On (SSO) Integration Service
 * Supports SAML 2.0 and OAuth 2.0 for enterprise authentication
 */
class SSOIntegration {
  constructor(config = {}) {
    this.config = {
      samlCertPath: config.samlCertPath || process.env.SAML_CERT_PATH,
      samlPrivateKeyPath: config.samlPrivateKeyPath || process.env.SAML_PRIVATE_KEY_PATH,
      entityId: config.entityId || process.env.SAML_ENTITY_ID || 'vddm-platform',
      assertionConsumerServiceUrl: config.assertionConsumerServiceUrl || process.env.SAML_ACS_URL,
      singleLogoutServiceUrl: config.singleLogoutServiceUrl || process.env.SAML_SLS_URL,
      ...config
    };

    this.samlProviders = new Map();
    this.oauthProviders = new Map();
  }

  /**
   * Initialize SSO integration
   */
  async initialize() {
    try {
      await this.loadSSOProviders();
      logger.info('SSO Integration initialized');
    } catch (error) {
      logger.error('Failed to initialize SSO integration:', error);
      throw error;
    }
  }

  /**
   * Load SSO providers from database
   */
  async loadSSOProviders() {
    const providers = await db('sso_providers')
      .where('is_active', true)
      .select('*');

    for (const provider of providers) {
      if (provider.type === 'saml') {
        await this.configureSAMLProvider(provider);
      } else if (provider.type === 'oauth') {
        await this.configureOAuthProvider(provider);
      }
    }

    logger.info(`Loaded ${providers.length} SSO providers`);
  }

  /**
   * Configure SAML provider
   */
  async configureSAMLProvider(providerConfig) {
    try {
      const sp = new saml2.ServiceProvider({
        entity_id: this.config.entityId,
        private_key: providerConfig.private_key || this.config.samlPrivateKeyPath,
        certificate: providerConfig.certificate || this.config.samlCertPath,
        assert_endpoint: this.config.assertionConsumerServiceUrl,
        force_authn: providerConfig.force_authn || false,
        auth_context: {
          comparison: 'exact',
          class_refs: ['urn:oasis:names:tc:SAML:1.0:am:password']
        },
        nameid_format: 'urn:oasis:names:tc:SAML:2.0:nameid-format:transient',
        sign_get_request: false,
        allow_unencrypted_assertion: true
      });

      const idp = new saml2.IdentityProvider({
        sso_login_url: providerConfig.sso_login_url,
        sso_logout_url: providerConfig.sso_logout_url,
        certificates: [providerConfig.idp_certificate]
      });

      this.samlProviders.set(providerConfig.id, {
        config: providerConfig,
        sp,
        idp
      });

      logger.info(`SAML provider configured: ${providerConfig.name}`);
      
    } catch (error) {
      logger.error(`Failed to configure SAML provider ${providerConfig.name}:`, error);
    }
  }

  /**
   * Configure OAuth provider
   */
  async configureOAuthProvider(providerConfig) {
    try {
      this.oauthProviders.set(providerConfig.id, {
        config: providerConfig,
        clientId: providerConfig.client_id,
        clientSecret: providerConfig.client_secret,
        authUrl: providerConfig.auth_url,
        tokenUrl: providerConfig.token_url,
        userInfoUrl: providerConfig.user_info_url,
        scopes: providerConfig.scopes ? providerConfig.scopes.split(',') : ['openid', 'profile', 'email']
      });

      logger.info(`OAuth provider configured: ${providerConfig.name}`);
      
    } catch (error) {
      logger.error(`Failed to configure OAuth provider ${providerConfig.name}:`, error);
    }
  }

  /**
   * Initiate SAML authentication
   */
  async initiateSAMLAuth(providerId, relayState = null) {
    try {
      const provider = this.samlProviders.get(parseInt(providerId));
      if (!provider) {
        throw new Error('SAML provider not found');
      }

      const loginUrl = provider.sp.create_login_request_url(
        provider.idp,
        {},
        relayState
      );

      return { loginUrl };
      
    } catch (error) {
      logger.error('SAML auth initiation failed:', error);
      throw error;
    }
  }

  /**
   * Process SAML response
   */
  async processSAMLResponse(providerId, samlResponse, relayState) {
    try {
      const provider = this.samlProviders.get(parseInt(providerId));
      if (!provider) {
        throw new Error('SAML provider not found');
      }

      return new Promise((resolve, reject) => {
        provider.sp.post_assert(provider.idp, { SAMLResponse: samlResponse }, async (err, samlAssert) => {
          if (err) {
            logger.error('SAML assertion failed:', err);
            return reject(err);
          }

          try {
            // Extract user information from SAML assertion
            const userInfo = {
              email: samlAssert.user.email || samlAssert.user.name_id,
              firstName: samlAssert.user.given_name,
              lastName: samlAssert.user.surname,
              displayName: samlAssert.user.name,
              organizationId: provider.config.organization_id,
              ssoProviderId: providerId,
              externalId: samlAssert.user.name_id
            };

            // Create or update user
            const user = await this.createOrUpdateSSOUser(userInfo);
            
            // Generate JWT token
            const token = this.generateJWTToken(user);

            resolve({
              user,
              token,
              relayState
            });
            
          } catch (error) {
            logger.error('SAML user processing failed:', error);
            reject(error);
          }
        });
      });
      
    } catch (error) {
      logger.error('SAML response processing failed:', error);
      throw error;
    }
  }

  /**
   * Initiate OAuth authentication
   */
  async initiateOAuthAuth(providerId, state = null) {
    try {
      const provider = this.oauthProviders.get(parseInt(providerId));
      if (!provider) {
        throw new Error('OAuth provider not found');
      }

      const params = new URLSearchParams({
        response_type: 'code',
        client_id: provider.clientId,
        redirect_uri: `${process.env.FRONTEND_URL}/auth/oauth/callback/${providerId}`,
        scope: provider.scopes.join(' '),
        state: state || Math.random().toString(36).substring(7)
      });

      const authUrl = `${provider.authUrl}?${params.toString()}`;

      return { authUrl, state };
      
    } catch (error) {
      logger.error('OAuth auth initiation failed:', error);
      throw error;
    }
  }

  /**
   * Process OAuth callback
   */
  async processOAuthCallback(providerId, code, state) {
    try {
      const provider = this.oauthProviders.get(parseInt(providerId));
      if (!provider) {
        throw new Error('OAuth provider not found');
      }

      // Exchange code for access token
      const tokenResponse = await fetch(provider.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: provider.clientId,
          client_secret: provider.clientSecret,
          code,
          redirect_uri: `${process.env.FRONTEND_URL}/auth/oauth/callback/${providerId}`
        })
      });

      const tokenData = await tokenResponse.json();
      
      if (!tokenData.access_token) {
        throw new Error('Failed to obtain access token');
      }

      // Get user information
      const userResponse = await fetch(provider.userInfoUrl, {
        headers: {
          'Authorization': `Bearer ${tokenData.access_token}`,
          'Accept': 'application/json'
        }
      });

      const userData = await userResponse.json();

      // Extract user information
      const userInfo = {
        email: userData.email,
        firstName: userData.given_name || userData.first_name,
        lastName: userData.family_name || userData.last_name,
        displayName: userData.name || `${userData.given_name} ${userData.family_name}`,
        organizationId: provider.config.organization_id,
        ssoProviderId: providerId,
        externalId: userData.sub || userData.id
      };

      // Create or update user
      const user = await this.createOrUpdateSSOUser(userInfo);
      
      // Generate JWT token
      const token = this.generateJWTToken(user);

      return {
        user,
        token,
        state
      };
      
    } catch (error) {
      logger.error('OAuth callback processing failed:', error);
      throw error;
    }
  }

  /**
   * Create or update SSO user
   */
  async createOrUpdateSSOUser(userInfo) {
    try {
      // Check if user exists by email or external ID
      let user = await db('users')
        .where('email', userInfo.email)
        .orWhere(function() {
          this.where('sso_provider_id', userInfo.ssoProviderId)
            .where('external_id', userInfo.externalId);
        })
        .first();

      if (user) {
        // Update existing user
        await db('users')
          .where('id', user.id)
          .update({
            first_name: userInfo.firstName,
            last_name: userInfo.lastName,
            display_name: userInfo.displayName,
            sso_provider_id: userInfo.ssoProviderId,
            external_id: userInfo.externalId,
            last_login_at: new Date(),
            updated_at: new Date()
          });

        user = await db('users').where('id', user.id).first();
      } else {
        // Create new user
        const [userId] = await db('users').insert({
          email: userInfo.email,
          first_name: userInfo.firstName,
          last_name: userInfo.lastName,
          display_name: userInfo.displayName,
          organization_id: userInfo.organizationId,
          sso_provider_id: userInfo.ssoProviderId,
          external_id: userInfo.externalId,
          is_verified: true, // SSO users are pre-verified
          auth_method: 'sso',
          last_login_at: new Date(),
          created_at: new Date(),
          updated_at: new Date()
        }).returning('id');

        user = await db('users').where('id', userId).first();

        // Assign default role for new SSO users
        await this.assignDefaultRole(user.id, userInfo.organizationId);
      }

      return user;
      
    } catch (error) {
      logger.error('SSO user creation/update failed:', error);
      throw error;
    }
  }

  /**
   * Assign default role to new SSO user
   */
  async assignDefaultRole(userId, organizationId) {
    try {
      // Get organization's default role for SSO users
      const orgConfig = await db('organizations')
        .where('id', organizationId)
        .select('default_sso_role')
        .first();

      const defaultRole = orgConfig?.default_sso_role || 'researcher';

      const role = await db('roles').where('name', defaultRole).first();
      if (role) {
        await db('user_roles').insert({
          user_id: userId,
          role_id: role.id,
          assigned_by: null, // System assigned
          created_at: new Date()
        });

        logger.info(`Assigned default role '${defaultRole}' to SSO user ${userId}`);
      }
      
    } catch (error) {
      logger.error('Default role assignment failed:', error);
    }
  }

  /**
   * Generate JWT token for SSO user
   */
  generateJWTToken(user) {
    const payload = {
      userId: user.id,
      email: user.email,
      organizationId: user.organization_id,
      authMethod: 'sso',
      ssoProviderId: user.sso_provider_id
    };

    return jwt.sign(payload, process.env.JWT_SECRET || 'vddm-secret-key', {
      expiresIn: '24h',
      issuer: 'vddm-platform',
      audience: 'vddm-users'
    });
  }

  /**
   * Get available SSO providers for organization
   */
  async getAvailableProviders(organizationId) {
    try {
      const providers = await db('sso_providers')
        .where('organization_id', organizationId)
        .where('is_active', true)
        .select('id', 'name', 'type', 'description', 'logo_url')
        .orderBy('name');

      return providers;
      
    } catch (error) {
      logger.error('Failed to get SSO providers:', error);
      return [];
    }
  }

  /**
   * Initiate SSO logout
   */
  async initiateSSOLogout(userId) {
    try {
      const user = await db('users')
        .where('id', userId)
        .select('sso_provider_id', 'external_id')
        .first();

      if (!user || !user.sso_provider_id) {
        return null; // Not an SSO user
      }

      const provider = this.samlProviders.get(user.sso_provider_id);
      if (provider && provider.config.type === 'saml') {
        // Generate SAML logout request
        const logoutUrl = provider.sp.create_logout_request_url(
          provider.idp,
          { name_id: user.external_id }
        );

        return { logoutUrl };
      }

      return null; // OAuth doesn't typically have logout URLs
      
    } catch (error) {
      logger.error('SSO logout initiation failed:', error);
      return null;
    }
  }

  /**
   * Middleware for SSO authentication
   */
  middleware() {
    return {
      // SAML assertion consumer service
      samlAcs: async (req, res) => {
        try {
          const { providerId } = req.params;
          const { SAMLResponse, RelayState } = req.body;

          const result = await this.processSAMLResponse(providerId, SAMLResponse, RelayState);
          
          // Redirect to frontend with token
          const redirectUrl = RelayState || `${process.env.FRONTEND_URL}/dashboard`;
          res.redirect(`${redirectUrl}?token=${result.token}`);
          
        } catch (error) {
          logger.error('SAML ACS error:', error);
          res.redirect(`${process.env.FRONTEND_URL}/login?error=sso_failed`);
        }
      },

      // OAuth callback handler
      oauthCallback: async (req, res) => {
        try {
          const { providerId } = req.params;
          const { code, state } = req.query;

          const result = await this.processOAuthCallback(providerId, code, state);
          
          // Redirect to frontend with token
          res.redirect(`${process.env.FRONTEND_URL}/dashboard?token=${result.token}`);
          
        } catch (error) {
          logger.error('OAuth callback error:', error);
          res.redirect(`${process.env.FRONTEND_URL}/login?error=sso_failed`);
        }
      }
    };
  }
}

module.exports = SSOIntegration;
