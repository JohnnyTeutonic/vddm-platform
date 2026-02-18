import React, { useState, useMemo } from 'react';
import styled from 'styled-components';
import { 
  Brain, 
  BarChart3, 
  TrendingUp, 
  Users, 
  CheckCircle, 
  AlertTriangle,
  Info,
  Eye,
  Zap,
  Target,
  Play,
  Settings
} from 'lucide-react';
import toast from 'react-hot-toast';

// Components
import LoadingSpinner from './LoadingSpinner';

// API
import { generateComprehensiveCritique, generateTargetedCritique, getAvailableCritics } from '../services/api';

const Container = styled.div`
  background: white;
  border-radius: 1rem;
  padding: 2rem;
  border: 1px solid ${props => props.theme.colors.border};
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 2rem;
`;

const Title = styled.h2`
  font-size: 1.5rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const ActionButtons = styled.div`
  display: flex;
  gap: 1rem;
`;

const ActionButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid ${props => props.primary ? props.theme.colors.primary : props.theme.colors.border};
  background: ${props => props.primary ? props.theme.colors.primary : 'white'};
  color: ${props => props.primary ? 'white' : props.theme.colors.text};
  border-radius: 0.5rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 0.9rem;
  
  &:hover {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.surface};
    border-color: ${props => props.theme.colors.primary};
  }
  
  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const ConsensusOverview = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
  margin-bottom: 2rem;
`;

const MetricCard = styled.div`
  background: ${props => props.theme.colors.surface};
  padding: 1.5rem;
  border-radius: 0.75rem;
  text-align: center;
`;

const MetricValue = styled.div`
  font-size: 2rem;
  font-weight: 700;
  color: ${props => {
    if (props.type === 'confidence' && props.value >= 0.8) return props.theme.colors.success;
    if (props.type === 'confidence' && props.value >= 0.6) return props.theme.colors.warning;
    if (props.type === 'confidence' && props.value < 0.6) return props.theme.colors.error;
    return props.theme.colors.primary;
  }};
  margin-bottom: 0.5rem;
`;

const MetricLabel = styled.div`
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.9rem;
  font-weight: 500;
`;

const ConsensusSection = styled.div`
  margin-bottom: 2rem;
`;

const SectionTitle = styled.h3`
  font-size: 1.2rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const ConsensusCard = styled.div`
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  padding: 1.5rem;
  margin-bottom: 1rem;
  background: white;
`;

const ConsensusHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
`;

const ConsensusStrength = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border-radius: 2rem;
  font-size: 0.9rem;
  font-weight: 500;
  background: ${props => {
    switch (props.strength) {
      case 'strong': return props.theme.colors.success + '20';
      case 'moderate': return props.theme.colors.warning + '20';
      case 'weak': return props.theme.colors.error + '20';
      default: return props.theme.colors.surface;
    }
  }};
  color: ${props => {
    switch (props.strength) {
      case 'strong': return props.theme.colors.success;
      case 'moderate': return props.theme.colors.warning;
      case 'weak': return props.theme.colors.error;
      default: return props.theme.colors.text;
    }
  }};
`;

const ModelBreakdown = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
`;

const ModelCard = styled.div`
  background: ${props => props.theme.colors.surface};
  padding: 1rem;
  border-radius: 0.5rem;
  text-align: center;
`;

const ModelName = styled.div`
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: 0.5rem;
`;

const ModelScore = styled.div`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${props => props.theme.colors.primary};
  margin-bottom: 0.25rem;
`;

const ModelRole = styled.div`
  font-size: 0.8rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const QualityDimensions = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
`;

const DimensionCard = styled.div`
  text-align: center;
`;

const DimensionName = styled.div`
  font-size: 0.9rem;
  color: ${props => props.theme.colors.textSecondary};
  margin-bottom: 0.5rem;
  text-transform: capitalize;
`;

const DimensionBar = styled.div`
  height: 8px;
  background: ${props => props.theme.colors.border};
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 0.25rem;
`;

const DimensionFill = styled.div`
  height: 100%;
  background: ${props => {
    if (props.score >= 0.8) return props.theme.colors.success;
    if (props.score >= 0.6) return props.theme.colors.warning;
    return props.theme.colors.error;
  }};
  width: ${props => props.score * 100}%;
  transition: width 0.3s ease;
`;

const DimensionScore = styled.div`
  font-size: 0.8rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
`;

const ReasoningText = styled.div`
  background: ${props => props.theme.colors.surface};
  padding: 1rem;
  border-radius: 0.5rem;
  border-left: 4px solid ${props => props.theme.colors.primary};
  line-height: 1.6;
  color: ${props => props.theme.colors.text};
`;

const ConflictResolution = styled.div`
  margin-top: 1rem;
  padding: 1rem;
  background: ${props => props.theme.colors.warning}10;
  border-radius: 0.5rem;
  border-left: 4px solid ${props => props.theme.colors.warning};
`;

const ConflictTitle = styled.div`
  font-weight: 600;
  color: ${props => props.theme.colors.warning};
  margin-bottom: 0.5rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 3rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const EmptyIcon = styled.div`
  font-size: 3rem;
  margin-bottom: 1rem;
  opacity: 0.5;
`;

const CritiqueVisualization = ({ paperId, critiqueHistory, loading, onRefresh }) => {
  const [selectedCritique, setSelectedCritique] = useState(null);
  const [generatingCritique, setGeneratingCritique] = useState(false);

  // Process critique data for visualization
  const processedData = useMemo(() => {
    if (!critiqueHistory?.critiques) return null;

    const critiques = critiqueHistory.critiques;
    const totalAssessments = critiques.length;
    
    // Calculate overall metrics
    const avgConfidence = critiques.reduce((sum, c) => 
      sum + (c.consensus?.overall_confidence || 0), 0) / totalAssessments;
    
    const strongConsensus = critiques.filter(c => 
      c.consensus?.consensus_strength === 'strong').length;
    
    const modelPerformance = {};
    critiques.forEach(critique => {
      if (critique.evaluatorModels) {
        critique.evaluatorModels.forEach(model => {
          if (!modelPerformance[model]) {
            modelPerformance[model] = { count: 0, totalScore: 0 };
          }
          modelPerformance[model].count++;
          modelPerformance[model].totalScore += (critique.consensus?.overall_confidence || 0);
        });
      }
    });

    // Calculate average scores per model
    Object.keys(modelPerformance).forEach(model => {
      const perf = modelPerformance[model];
      perf.avgScore = perf.count > 0 ? perf.totalScore / perf.count : 0;
    });

    return {
      totalAssessments,
      avgConfidence,
      strongConsensusRate: (strongConsensus / totalAssessments) * 100,
      modelPerformance,
      recentCritiques: critiques.slice(-5) // Last 5 critiques
    };
  }, [critiqueHistory]);

  // Handle comprehensive critique generation
  const handleGenerateComprehensiveCritique = async () => {
    setGeneratingCritique(true);
    try {
      toast.loading('Generating comprehensive adversarial critique...', { id: 'critique' });
      
      const result = await generateComprehensiveCritique(paperId);
      
      toast.success('Comprehensive critique generated successfully!', { id: 'critique' });
      
      // Refresh the critique history
      if (onRefresh) onRefresh();
      
    } catch (error) {
      console.error('Failed to generate critique:', error);
      toast.error(error.message || 'Failed to generate critique', { id: 'critique' });
    } finally {
      setGeneratingCritique(false);
    }
  };

  // Handle targeted critique generation (placeholder - could expand with focus area selection)
  const handleGenerateTargetedCritique = async () => {
    setGeneratingCritique(true);
    try {
      toast.loading('Generating targeted adversarial critique...', { id: 'critique' });
      
      // For now, use default focus areas - could expand with UI to select specific areas
      const focusAreas = ['methodology', 'logic'];
      const result = await generateTargetedCritique(paperId, focusAreas);
      
      toast.success('Targeted critique generated successfully!', { id: 'critique' });
      
      // Refresh the critique history
      if (onRefresh) onRefresh();
      
    } catch (error) {
      console.error('Failed to generate targeted critique:', error);
      toast.error(error.message || 'Failed to generate targeted critique', { id: 'critique' });
    } finally {
      setGeneratingCritique(false);
    }
  };

  if (loading) {
    return (
      <Container>
        <LoadingSpinner />
      </Container>
    );
  }

  if (!processedData || processedData.totalAssessments === 0) {
    return (
      <Container>
        <Header>
          <Title>
            <Brain size={20} />
            Multi-LLM Critique Analysis
          </Title>
        </Header>
        
        <EmptyState>
          <EmptyIcon>
            <Brain size={48} />
          </EmptyIcon>
          <h3>No Critique Data</h3>
          <p>Run adversarial critiques to see consensus analysis and quality assessments.</p>
          
          <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <ActionButton 
              primary 
              onClick={handleGenerateComprehensiveCritique}
              disabled={generatingCritique}
            >
              <Play size={16} />
              {generatingCritique ? 'Generating...' : 'Run Comprehensive Critique'}
            </ActionButton>
            <ActionButton 
              onClick={handleGenerateTargetedCritique}
              disabled={generatingCritique}
            >
              <Target size={16} />
              Targeted Critique
            </ActionButton>
          </div>
        </EmptyState>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <Title>
          <Brain size={20} />
          Multi-LLM Critique Analysis
        </Title>
        
        <ActionButtons>
          <ActionButton 
            primary 
            onClick={handleGenerateComprehensiveCritique}
            disabled={generatingCritique}
          >
            <Play size={16} />
            {generatingCritique ? 'Generating...' : 'New Comprehensive Critique'}
          </ActionButton>
          <ActionButton 
            onClick={handleGenerateTargetedCritique}
            disabled={generatingCritique}
          >
            <Target size={16} />
            Targeted Critique
          </ActionButton>
        </ActionButtons>
      </Header>

      <ConsensusOverview>
        <MetricCard>
          <MetricValue type="count" value={processedData.totalAssessments}>
            {processedData.totalAssessments}
          </MetricValue>
          <MetricLabel>Total Assessments</MetricLabel>
        </MetricCard>
        
        <MetricCard>
          <MetricValue type="confidence" value={processedData.avgConfidence}>
            {(processedData.avgConfidence * 100).toFixed(0)}%
          </MetricValue>
          <MetricLabel>Avg Confidence</MetricLabel>
        </MetricCard>
        
        <MetricCard>
          <MetricValue type="consensus" value={processedData.strongConsensusRate}>
            {processedData.strongConsensusRate.toFixed(0)}%
          </MetricValue>
          <MetricLabel>Strong Consensus</MetricLabel>
        </MetricCard>
        
        <MetricCard>
          <MetricValue type="models" value={Object.keys(processedData.modelPerformance).length}>
            {Object.keys(processedData.modelPerformance).length}
          </MetricValue>
          <MetricLabel>AI Models</MetricLabel>
        </MetricCard>
      </ConsensusOverview>

      <ConsensusSection>
        <SectionTitle>
          <Users size={18} />
          Model Performance
        </SectionTitle>
        
        <ModelBreakdown>
          {Object.entries(processedData.modelPerformance).map(([model, perf]) => (
            <ModelCard key={model}>
              <ModelName>{model.toUpperCase()}</ModelName>
              <ModelScore>{(perf.avgScore * 100).toFixed(0)}%</ModelScore>
              <ModelRole>{perf.count} assessments</ModelRole>
            </ModelCard>
          ))}
        </ModelBreakdown>
      </ConsensusSection>

      <ConsensusSection>
        <SectionTitle>
          <BarChart3 size={18} />
          Recent Consensus Results
        </SectionTitle>
        
        {processedData.recentCritiques.map((critique, index) => (
          <ConsensusCard key={index}>
            <ConsensusHeader>
              <div>
                <strong>Assessment #{processedData.totalAssessments - index}</strong>
                <div style={{ fontSize: '0.9rem', color: '#64748b', marginTop: '0.25rem' }}>
                  {new Date(critique.timestamp).toLocaleDateString()}
                </div>
              </div>
              
              <ConsensusStrength strength={critique.consensus?.consensus_strength || 'moderate'}>
                {critique.consensus?.consensus_strength === 'strong' && <CheckCircle size={14} />}
                {critique.consensus?.consensus_strength === 'moderate' && <Info size={14} />}
                {critique.consensus?.consensus_strength === 'weak' && <AlertTriangle size={14} />}
                {critique.consensus?.consensus_strength || 'Moderate'} Consensus
              </ConsensusStrength>
            </ConsensusHeader>

            {critique.consensus?.final_scores && (
              <QualityDimensions>
                {Object.entries(critique.consensus.final_scores).map(([dimension, score]) => (
                  <DimensionCard key={dimension}>
                    <DimensionName>{dimension}</DimensionName>
                    <DimensionBar>
                      <DimensionFill score={score} />
                    </DimensionBar>
                    <DimensionScore>{(score * 100).toFixed(0)}%</DimensionScore>
                  </DimensionCard>
                ))}
              </QualityDimensions>
            )}

            {critique.consensus?.final_reasoning && (
              <ReasoningText>
                <strong>Consensus Reasoning:</strong><br />
                {critique.consensus.final_reasoning.substring(0, 300)}
                {critique.consensus.final_reasoning.length > 300 ? '...' : ''}
              </ReasoningText>
            )}

            {critique.consensus?.resolved_conflicts && critique.consensus.resolved_conflicts.length > 0 && (
              <ConflictResolution>
                <ConflictTitle>
                  <Target size={14} />
                  Resolved Conflicts
                </ConflictTitle>
                {critique.consensus.resolved_conflicts.slice(0, 2).map((conflict, i) => (
                  <div key={i} style={{ marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                    <strong>{conflict.dimension}:</strong> {conflict.resolution}
                  </div>
                ))}
              </ConflictResolution>
            )}
          </ConsensusCard>
        ))}
      </ConsensusSection>
    </Container>
  );
};

export default CritiqueVisualization;
