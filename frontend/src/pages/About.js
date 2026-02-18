import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import {
  Shield,
  Brain,
  Target,
  Zap,
  Users,
  BookOpen,
  ArrowRight
} from 'lucide-react';

const Container = styled.div`
  max-width: 1000px;
  margin: 0 auto;
  padding: ${props => props.theme.spacing.xl};
`;

const Hero = styled.div`
  text-align: center;
  padding: ${props => props.theme.spacing.xxl} 0;
  margin-bottom: ${props => props.theme.spacing.xxl};
`;

const Title = styled.h1`
  font-size: 2.5rem;
  font-weight: 700;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
`;

const Subtitle = styled.p`
  font-size: 1.25rem;
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.6;
`;

const Section = styled.section`
  margin-bottom: ${props => props.theme.spacing.xxl};
`;

const SectionTitle = styled.h2`
  font-size: 1.75rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.lg};
`;

const Text = styled.p`
  color: ${props => props.theme.colors.text};
  line-height: 1.8;
  margin-bottom: ${props => props.theme.spacing.md};
`;

const FeatureGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: ${props => props.theme.spacing.lg};
  margin-top: ${props => props.theme.spacing.xl};
`;

const FeatureCard = styled.div`
  padding: ${props => props.theme.spacing.xl};
  background: ${props => props.theme.colors.surface};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
`;

const FeatureIcon = styled.div`
  width: 3rem;
  height: 3rem;
  border-radius: 0.5rem;
  background: ${props => props.theme.colors.primary}20;
  color: ${props => props.theme.colors.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: ${props => props.theme.spacing.md};
`;

const FeatureTitle = styled.h3`
  font-size: 1.1rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.sm};
`;

const FeatureText = styled.p`
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.6;
  font-size: 0.95rem;
`;

const CTASection = styled.div`
  background: linear-gradient(135deg, ${props => props.theme.colors.primary}, ${props => props.theme.colors.primaryHover});
  color: white;
  padding: ${props => props.theme.spacing.xxl};
  border-radius: 1rem;
  text-align: center;
  margin-top: ${props => props.theme.spacing.xxl};
`;

const CTATitle = styled.h2`
  font-size: 2rem;
  font-weight: 700;
  margin-bottom: ${props => props.theme.spacing.md};
`;

const CTAText = styled.p`
  font-size: 1.1rem;
  margin-bottom: ${props => props.theme.spacing.xl};
  opacity: 0.95;
`;

const CTAButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
  padding: ${props => props.theme.spacing.md} ${props => props.theme.spacing.xl};
  background: white;
  color: ${props => props.theme.colors.primary};
  border-radius: 0.5rem;
  font-weight: 600;
  text-decoration: none;
  transition: all 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
  }
`;

function About() {
  return (
    <Container>
      <Hero>
        <Title>About VDDM Platform</Title>
        <Subtitle>
          Systematically harden your research through adversarial AI testing
          and comprehensive defence matrix deployment
        </Subtitle>
      </Hero>

      <Section>
        <SectionTitle>What is VDDM?</SectionTitle>
        <Text>
          The Vulnerability-Driven Defence Matrix (VDDM) Platform implements a novel methodology 
          for academic research validation. Rather than waiting for post-publication criticism, 
          researchers can proactively deploy specialised AI critics to identify vulnerabilities 
          and build comprehensive defence responses before submission.
        </Text>
        <Text>
          Traditional academic publishing follows a reactive cycle: Research → Publication → 
          Criticism → Defensive Response. This creates systematic vulnerabilities that undermine 
          scientific progress and researcher credibility. VDDM inverts this paradigm.
        </Text>
      </Section>

      <Section>
        <SectionTitle>Key Features</SectionTitle>
        <FeatureGrid>
          <FeatureCard>
            <FeatureIcon>
              <Brain size={24} />
            </FeatureIcon>
            <FeatureTitle>Adversarial AI Engine</FeatureTitle>
            <FeatureText>
              Deploy the "Fatal Five" specialised AI critics to systematically attack your 
              research from multiple perspectives and identify potential vulnerabilities.
            </FeatureText>
          </FeatureCard>

          <FeatureCard>
            <FeatureIcon>
              <Shield size={24} />
            </FeatureIcon>
            <FeatureTitle>Defence Matrix Builder</FeatureTitle>
            <FeatureText>
              Create comprehensive, evidence-based defence responses with AI assistance, 
              keyword tagging, and citation management.
            </FeatureText>
          </FeatureCard>

          <FeatureCard>
            <FeatureIcon>
              <Target size={24} />
            </FeatureIcon>
            <FeatureTitle>Semantic Search</FeatureTitle>
            <FeatureText>
              Find relevant defences instantly using context-aware semantic search powered 
              by transformer embeddings.
            </FeatureText>
          </FeatureCard>

          <FeatureCard>
            <FeatureIcon>
              <Zap size={24} />
            </FeatureIcon>
            <FeatureTitle>Real-Time Collaboration</FeatureTitle>
            <FeatureText>
              Work with multiple researchers simultaneously using WebSocket-powered 
              collaborative editing with operational transformation.
            </FeatureText>
          </FeatureCard>

          <FeatureCard>
            <FeatureIcon>
              <Users size={24} />
            </FeatureIcon>
            <FeatureTitle>Multi-Protocol Validation</FeatureTitle>
            <FeatureText>
              Test consciousness detection across different elicitation aesthetics to ensure 
              robust, systematic coverage.
            </FeatureText>
          </FeatureCard>

          <FeatureCard>
            <FeatureIcon>
              <BookOpen size={24} />
            </FeatureIcon>
            <FeatureTitle>Academic Integration</FeatureTitle>
            <FeatureText>
              Export to professional LaTeX, validate citations, and generate submission-ready 
              packages for major journals.
            </FeatureText>
          </FeatureCard>
        </FeatureGrid>
      </Section>

      <Section>
        <SectionTitle>The Fatal Five Critics</SectionTitle>
        <Text>
          Our adversarial AI engine deploys five specialised critics, each attacking your 
          research from a unique perspective:
        </Text>
        <ul style={{ paddingLeft: '2rem', lineHeight: '1.8' }}>
          <li><strong>Methodological Assassin</strong>: Ruthlessly examines experimental design, sample sizes, and statistical validity</li>
          <li><strong>Logical Destructor</strong>: Systematically dismantles argument structure and identifies fallacies</li>
          <li><strong>Evidence Fundamentalist</strong>: Demands bulletproof evidence and challenges data quality</li>
          <li><strong>Historical Sceptic</strong>: Questions precedents, context, and prior work citations</li>
          <li><strong>Devil's Advocate</strong>: Presents the strongest possible counterarguments</li>
        </ul>
      </Section>

      <Section>
        <SectionTitle>Who Uses VDDM?</SectionTitle>
        <Text>
          VDDM is designed for researchers, academics, and institutions who want to:
        </Text>
        <ul style={{ paddingLeft: '2rem', lineHeight: '1.8' }}>
          <li>Strengthen research before submission to high-impact journals</li>
          <li>Prepare comprehensive responses to anticipated reviewer objections</li>
          <li>Build institutional defence matrix repositories</li>
          <li>Collaborate on systematic vulnerability identification</li>
          <li>Ensure rigourous pre-publication validation</li>
        </ul>
      </Section>

      <CTASection>
        <CTATitle>Ready to Harden Your Research?</CTATitle>
        <CTAText>
          Start building your defence matrix and systematically address potential objections 
          before they become publication obstacles.
        </CTAText>
        <CTAButton to="/papers">
          Get Started
          <ArrowRight size={20} />
        </CTAButton>
      </CTASection>
    </Container>
  );
}

export default About;

