import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { 
  Brain, 
  Shield, 
  Zap, 
  Users, 
  BookOpen, 
  Target,
  ArrowRight,
  CheckCircle,
  Star
} from 'lucide-react';

const HomeContainer = styled.div`
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
`;

const HeroSection = styled.section`
  padding: 4rem 2rem;
  text-align: center;
  color: white;
`;

const HeroTitle = styled.h1`
  font-size: 3.5rem;
  font-weight: 800;
  margin-bottom: 1.5rem;
  background: linear-gradient(135deg, #ffffff 0%, #f0f0f0 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  
  @media (max-width: 768px) {
    font-size: 2.5rem;
  }
`;

const HeroSubtitle = styled.p`
  font-size: 1.5rem;
  margin-bottom: 2rem;
  opacity: 0.9;
  max-width: 800px;
  margin-left: auto;
  margin-right: auto;
  
  @media (max-width: 768px) {
    font-size: 1.25rem;
  }
`;

const CTAButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  background: rgba(255, 255, 255, 0.2);
  color: white;
  padding: 1rem 2rem;
  border-radius: 50px;
  text-decoration: none;
  font-weight: 600;
  font-size: 1.1rem;
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.3);
  transition: all 0.3s ease;
  
  &:hover {
    background: rgba(255, 255, 255, 0.3);
    transform: translateY(-2px);
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
  }
`;

const FeaturesSection = styled.section`
  background: white;
  padding: 4rem 2rem;
`;

const Container = styled.div`
  max-width: 1200px;
  margin: 0 auto;
`;

const SectionTitle = styled.h2`
  font-size: 2.5rem;
  font-weight: 700;
  text-align: center;
  margin-bottom: 3rem;
  color: ${props => props.theme.colors.text};
`;

const FeaturesGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 2rem;
  margin-bottom: 4rem;
`;

const FeatureCard = styled.div`
  background: ${props => props.theme.colors.surface};
  padding: 2rem;
  border-radius: 1rem;
  border: 1px solid ${props => props.theme.colors.border};
  transition: all 0.3s ease;
  
  &:hover {
    transform: translateY(-5px);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
    border-color: ${props => props.theme.colors.primary};
  }
`;

const FeatureIcon = styled.div`
  width: 60px;
  height: 60px;
  background: linear-gradient(135deg, ${props => props.theme.colors.primary} 0%, ${props => props.theme.colors.primaryHover} 100%);
  border-radius: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1.5rem;
  color: white;
`;

const FeatureTitle = styled.h3`
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: ${props => props.theme.colors.text};
`;

const FeatureDescription = styled.p`
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.6;
`;

const StatsSection = styled.section`
  background: ${props => props.theme.colors.surface};
  padding: 4rem 2rem;
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 2rem;
  text-align: center;
`;

const StatCard = styled.div`
  padding: 2rem;
`;

const StatNumber = styled.div`
  font-size: 3rem;
  font-weight: 800;
  color: ${props => props.theme.colors.primary};
  margin-bottom: 0.5rem;
`;

const StatLabel = styled.div`
  font-size: 1.1rem;
  color: ${props => props.theme.colors.textSecondary};
  font-weight: 500;
`;

const TestimonialsSection = styled.section`
  background: white;
  padding: 4rem 2rem;
`;

const TestimonialCard = styled.div`
  background: ${props => props.theme.colors.surface};
  padding: 2rem;
  border-radius: 1rem;
  border-left: 4px solid ${props => props.theme.colors.primary};
  margin-bottom: 2rem;
`;

const TestimonialText = styled.p`
  font-style: italic;
  font-size: 1.1rem;
  line-height: 1.6;
  margin-bottom: 1rem;
  color: ${props => props.theme.colors.text};
`;

const TestimonialAuthor = styled.div`
  font-weight: 600;
  color: ${props => props.theme.colors.primary};
`;

const Home = () => {
  return (
    <HomeContainer>
      <HeroSection>
        <HeroTitle>
          Revolutionary Academic Defense System
        </HeroTitle>
        <HeroSubtitle>
          Deploy bulletproof research through multi-LLM consensus validation and systematic adversarial testing
        </HeroSubtitle>
        <CTAButton to="/search">
          Explore Defense Matrix
          <ArrowRight size={20} />
        </CTAButton>
      </HeroSection>

      <FeaturesSection>
        <Container>
          <SectionTitle>Powered by Multi-LLM Consensus</SectionTitle>
          
          <FeaturesGrid>
            <FeatureCard>
              <FeatureIcon>
                <Brain size={30} />
              </FeatureIcon>
              <FeatureTitle>Cross-Model Evaluation</FeatureTitle>
              <FeatureDescription>
                NEVER allows AI models to evaluate their own work. Claude, GPT-4, and Gemini 
                provide independent assessments with evidence-based consensus building.
              </FeatureDescription>
            </FeatureCard>

            <FeatureCard>
              <FeatureIcon>
                <Shield size={30} />
              </FeatureIcon>
              <FeatureTitle>Adversarial Testing</FeatureTitle>
              <FeatureDescription>
                10+ specialized AI critics systematically attack research from every angle: 
                philosophical, methodological, empirical, and logical perspectives.
              </FeatureDescription>
            </FeatureCard>

            <FeatureCard>
              <FeatureIcon>
                <Zap size={30} />
              </FeatureIcon>
              <FeatureTitle>Real-Time Collaboration</FeatureTitle>
              <FeatureDescription>
                Live multi-user editing with operational transformation, AI-assisted 
                collaboration, and conflict resolution for seamless research development.
              </FeatureDescription>
            </FeatureCard>

            <FeatureCard>
              <FeatureIcon>
                <Users size={30} />
              </FeatureIcon>
              <FeatureTitle>Transparent Reasoning</FeatureTitle>
              <FeatureDescription>
                Full reasoning trails for all consensus decisions. No black boxes - 
                every quality assessment includes detailed evidence and conflict resolution.
              </FeatureDescription>
            </FeatureCard>

            <FeatureCard>
              <FeatureIcon>
                <BookOpen size={30} />
              </FeatureIcon>
              <FeatureTitle>Academic Integration</FeatureTitle>
              <FeatureDescription>
                Seamless integration with Overleaf, Zotero, Mendeley, and direct 
                submission to major publishers with embedded defense matrices.
              </FeatureDescription>
            </FeatureCard>

            <FeatureCard>
              <FeatureIcon>
                <Target size={30} />
              </FeatureIcon>
              <FeatureTitle>Systematic Defense</FeatureTitle>
              <FeatureDescription>
                Comprehensive defense matrices with 67+ systematic protocols. 
                Query-based defense retrieval with semantic search and contextual responses.
              </FeatureDescription>
            </FeatureCard>
          </FeaturesGrid>
        </Container>
      </FeaturesSection>

      <StatsSection>
        <Container>
          <SectionTitle>Platform Impact</SectionTitle>
          <StatsGrid>
            <StatCard>
              <StatNumber>10+</StatNumber>
              <StatLabel>AI Critics</StatLabel>
            </StatCard>
            <StatCard>
              <StatNumber>67</StatNumber>
              <StatLabel>Defense Protocols</StatLabel>
            </StatCard>
            <StatCard>
              <StatNumber>3</StatNumber>
              <StatLabel>LLM Consensus Models</StatLabel>
            </StatCard>
            <StatCard>
              <StatNumber>Multi-AI</StatNumber>
              <StatLabel>Bias Reduction</StatLabel>
            </StatCard>
          </StatsGrid>
        </Container>
      </StatsSection>

      <TestimonialsSection>
        <Container>
          <SectionTitle>Revolutionary Approach</SectionTitle>
          
          <TestimonialCard>
            <TestimonialText>
              "The multi-LLM consensus system eliminates the echo chamber problem that 
              plagued previous AI evaluation systems. By preventing self-evaluation and 
              using evidence-based conflict resolution, VDDM represents a breakthrough 
              in academic validation methodology."
            </TestimonialText>
            <TestimonialAuthor>
              — Advanced AI Research Methodology
            </TestimonialAuthor>
          </TestimonialCard>

          <TestimonialCard>
            <TestimonialText>
              "This platform transforms academic publishing from vulnerable speculation 
              into systematically defended intellectual warfare. The adversarial testing 
              approach ensures comprehensive objection handling before critics encounter your work."
            </TestimonialText>
            <TestimonialAuthor>
              — Academic Defense Strategy
            </TestimonialAuthor>
          </TestimonialCard>
        </Container>
      </TestimonialsSection>
    </HomeContainer>
  );
};

export default Home;
