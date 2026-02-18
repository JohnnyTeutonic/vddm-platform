import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Shield, Github, Mail } from 'lucide-react';

const FooterContainer = styled.footer`
  background: ${props => props.theme.colors.surface};
  border-top: 2px solid ${props => props.theme.colors.border};
  margin-top: auto;
`;

const FooterContent = styled.div`
  max-width: 1600px;
  margin: 0 auto;
  padding: ${props => props.theme.spacing.xl};
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: ${props => props.theme.spacing.xl};
`;

const FooterSection = styled.div``;

const FooterTitle = styled.h3`
  font-size: 1rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
`;

const FooterLinks = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: ${props => props.theme.spacing.sm};
`;

const FooterLink = styled(Link)`
  color: ${props => props.theme.colors.textSecondary};
  text-decoration: none;
  font-size: 0.9rem;
  transition: color 0.2s ease;

  &:hover {
    color: ${props => props.theme.colors.primary};
  }
`;

const FooterExternalLink = styled.a`
  color: ${props => props.theme.colors.textSecondary};
  text-decoration: none;
  font-size: 0.9rem;
  transition: color 0.2s ease;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};

  &:hover {
    color: ${props => props.theme.colors.primary};
  }
`;

const FooterDescription = styled.p`
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.9rem;
  line-height: 1.6;
  margin-bottom: ${props => props.theme.spacing.md};
`;

const FooterBottom = styled.div`
  border-top: 1px solid ${props => props.theme.colors.border};
  padding: ${props => props.theme.spacing.lg} ${props => props.theme.spacing.xl};
  text-align: center;
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.85rem;
`;

function Footer() {
  return (
    <FooterContainer>
      <FooterContent>
        <FooterSection>
          <FooterTitle>
            <Shield size={20} />
            VDDM Platform
          </FooterTitle>
          <FooterDescription>
            Vulnerability-Driven Defence Matrix Platform. Systematically harden your research 
            through adversarial AI testing and comprehensive defence response creation.
          </FooterDescription>
        </FooterSection>

        <FooterSection>
          <FooterTitle>Platform</FooterTitle>
          <FooterLinks>
            <li><FooterLink to="/search">Search Defence Matrix</FooterLink></li>
            <li><FooterLink to="/papers">Browse Papers</FooterLink></li>
            <li><FooterLink to="/about">About VDDM</FooterLink></li>
          </FooterLinks>
        </FooterSection>

        <FooterSection>
          <FooterTitle>Resources</FooterTitle>
          <FooterLinks>
            <li>
              <FooterExternalLink 
                href="https://github.com/your-org/vddm-platform" 
                target="_blank" 
                rel="noopener noreferrer"
              >
                <Github size={16} />
                GitHub Repository
              </FooterExternalLink>
            </li>
            <li>
              <FooterExternalLink href="/docs/DEFENSE_MATRIX_BUILDER.md">
                Documentation
              </FooterExternalLink>
            </li>
            <li>
              <FooterExternalLink href="/api/docs">
                API Documentation
              </FooterExternalLink>
            </li>
          </FooterLinks>
        </FooterSection>

        <FooterSection>
          <FooterTitle>Contact</FooterTitle>
          <FooterLinks>
            <li>
              <FooterExternalLink href="mailto:support@vddm-platform.org">
                <Mail size={16} />
                support@vddm-platform.org
              </FooterExternalLink>
            </li>
            <li>
              <FooterExternalLink 
                href="https://github.com/your-org/vddm-platform/issues" 
                target="_blank" 
                rel="noopener noreferrer"
              >
                Report Issues
              </FooterExternalLink>
            </li>
          </FooterLinks>
        </FooterSection>
      </FooterContent>

      <FooterBottom>
        © {new Date().getFullYear()} VDDM Platform. All rights reserved.
      </FooterBottom>
    </FooterContainer>
  );
}

export default Footer;

