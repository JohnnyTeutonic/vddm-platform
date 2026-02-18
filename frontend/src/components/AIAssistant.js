import React, { useState } from 'react';
import styled from 'styled-components';
import { useMutation } from 'react-query';
import toast from 'react-hot-toast';
import {
  Brain,
  Sparkles,
  BookOpen,
  TrendingUp,
  Copy,
  Check,
  Plus
} from 'lucide-react';

// API imports
import { generateResponseSuggestion, getRelevantEvidence } from '../services/api';
import LoadingSpinner from './LoadingSpinner';

const Container = styled.div`
  position: sticky;
  top: ${props => props.theme.spacing.xl};
  background: white;
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.75rem;
  overflow: hidden;
  max-height: calc(100vh - 100px);
  display: flex;
  flex-direction: column;
`;

const Header = styled.div`
  padding: ${props => props.theme.spacing.lg};
  background: linear-gradient(135deg, ${props => props.theme.colors.primary}, ${props => props.theme.colors.primaryHover});
  color: white;
`;

const Title = styled.h3`
  font-size: 1rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
  margin-bottom: ${props => props.theme.spacing.xs};
`;

const Subtitle = styled.p`
  font-size: 0.8rem;
  opacity: 0.9;
  margin: 0;
`;

const Content = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: ${props => props.theme.spacing.lg};
`;

const AssistantTabs = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.xs};
  margin-bottom: ${props => props.theme.spacing.lg};
  border-bottom: 1px solid ${props => props.theme.colors.border};
`;

const Tab = styled.button`
  padding: ${props => props.theme.spacing.sm} ${props => props.theme.spacing.md};
  background: none;
  border: none;
  border-bottom: 2px solid ${props => props.active ? props.theme.colors.primary : 'transparent'};
  color: ${props => props.active ? props.theme.colors.primary : props.theme.colors.textSecondary};
  font-weight: ${props => props.active ? '600' : '400'};
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    color: ${props => props.theme.colors.primary};
  }
`;

const AssistantSection = styled.div`
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const SectionTitle = styled.h4`
  font-size: 0.9rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
`;

const SuggestionBox = styled.div`
  padding: ${props => props.theme.spacing.md};
  background: ${props => props.theme.colors.surface};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  margin-bottom: ${props => props.theme.spacing.md};
  position: relative;
`;

const SuggestionText = styled.p`
  font-size: 0.85rem;
  line-height: 1.5;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.md};
`;

const SuggestionActions = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.sm};
`;

const SmallButton = styled.button`
  padding: 0.375rem 0.75rem;
  background: ${props => props.primary ? props.theme.colors.primary : 'white'};
  color: ${props => props.primary ? 'white' : props.theme.colors.text};
  border: 1px solid ${props => props.primary ? 'transparent' : props.theme.colors.border};
  border-radius: 0.375rem;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: 0.375rem;

  &:hover {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.primary};
    color: white;
  }
`;

const GenerateButton = styled.button`
  width: 100%;
  padding: ${props => props.theme.spacing.md};
  background: ${props => props.theme.colors.primary};
  color: white;
  border: none;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${props => props.theme.spacing.sm};

  &:hover:not(:disabled) {
    background: ${props => props.theme.colors.primaryHover};
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const EvidenceItem = styled.div`
  padding: ${props => props.theme.spacing.md};
  background: white;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  margin-bottom: ${props => props.theme.spacing.sm};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    background: ${props => props.theme.colors.primary}05;
  }
`;

const EvidenceTitle = styled.div`
  font-size: 0.85rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: 0.25rem;
`;

const EvidenceSnippet = styled.div`
  font-size: 0.75rem;
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.4;
`;

const EmptyState = styled.div`
  text-align: center;
  padding: ${props => props.theme.spacing.xl};
  color: ${props => props.theme.colors.textSecondary};
  font-size: 0.85rem;
`;

function AIAssistant({ objection, currentResponse, onSuggest }) {
  const [activeTab, setActiveTab] = useState('suggest');
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [evidence, setEvidence] = useState([]);

  const suggestionMutation = useMutation(
    () => generateResponseSuggestion({ objection, currentResponse }),
    {
      onSuccess: (data) => {
        setSuggestions(data.suggestions || []);
        toast.success('Suggestions generated!');
      },
      onError: () => {
        toast.error('Failed to generate suggestions');
      }
    }
  );

  const evidenceMutation = useMutation(
    () => getRelevantEvidence({ objection }),
    {
      onSuccess: (data) => {
        setEvidence(data.evidence || []);
        toast.success('Relevant evidence retrieved!');
      },
      onError: () => {
        toast.error('Failed to retrieve evidence');
      }
    }
  );

  const handleGenerateSuggestions = () => {
    if (!objection || !objection.trim()) {
      toast.error('Please enter an objection first');
      return;
    }
    suggestionMutation.mutate();
  };

  const handleFindEvidence = () => {
    if (!objection || !objection.trim()) {
      toast.error('Please enter an objection first');
      return;
    }
    evidenceMutation.mutate();
  };

  const handleCopySuggestion = (suggestion, index) => {
    navigator.clipboard.writeText(suggestion);
    setCopiedIndex(index);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleUseSuggestion = (suggestion) => {
    if (onSuggest) {
      onSuggest(suggestion);
      toast.success('Suggestion added to response!');
    }
  };

  return (
    <Container>
      <Header>
        <Title>
          <Brain size={18} />
          AI Assistant
        </Title>
        <Subtitle>Get help crafting your defense</Subtitle>
      </Header>

      <AssistantTabs>
        <Tab active={activeTab === 'suggest'} onClick={() => setActiveTab('suggest')}>
          <Sparkles size={14} /> Suggestions
        </Tab>
        <Tab active={activeTab === 'evidence'} onClick={() => setActiveTab('evidence')}>
          <BookOpen size={14} /> Evidence
        </Tab>
        <Tab active={activeTab === 'improve'} onClick={() => setActiveTab('improve')}>
          <TrendingUp size={14} /> Improve
        </Tab>
      </AssistantTabs>

      <Content>
        {activeTab === 'suggest' && (
          <AssistantSection>
            <SectionTitle>
              <Sparkles size={16} />
              Response Suggestions
            </SectionTitle>
            
            {suggestions.length === 0 ? (
              <EmptyState>
                Generate AI-powered response suggestions based on your objection
              </EmptyState>
            ) : (
              suggestions.map((suggestion, index) => (
                <SuggestionBox key={index}>
                  <SuggestionText>{suggestion}</SuggestionText>
                  <SuggestionActions>
                    <SmallButton primary onClick={() => handleUseSuggestion(suggestion)}>
                      <Plus size={12} />
                      Use
                    </SmallButton>
                    <SmallButton onClick={() => handleCopySuggestion(suggestion, index)}>
                      {copiedIndex === index ? <Check size={12} /> : <Copy size={12} />}
                      Copy
                    </SmallButton>
                  </SuggestionActions>
                </SuggestionBox>
              ))
            )}

            <GenerateButton
              onClick={handleGenerateSuggestions}
              disabled={suggestionMutation.isLoading || !objection}
            >
              {suggestionMutation.isLoading ? (
                <>
                  <LoadingSpinner size={16} />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles size={16} />
                  Generate Suggestions
                </>
              )}
            </GenerateButton>
          </AssistantSection>
        )}

        {activeTab === 'evidence' && (
          <AssistantSection>
            <SectionTitle>
              <BookOpen size={16} />
              Relevant Evidence
            </SectionTitle>
            
            {evidence.length === 0 ? (
              <EmptyState>
                Find relevant evidence from your defense matrix to support your response
              </EmptyState>
            ) : (
              evidence.map((item, index) => (
                <EvidenceItem key={index} onClick={() => handleUseSuggestion(item.text)}>
                  <EvidenceTitle>{item.title}</EvidenceTitle>
                  <EvidenceSnippet>{item.snippet}</EvidenceSnippet>
                </EvidenceItem>
              ))
            )}

            <GenerateButton
              onClick={handleFindEvidence}
              disabled={evidenceMutation.isLoading || !objection}
            >
              {evidenceMutation.isLoading ? (
                <>
                  <LoadingSpinner size={16} />
                  Searching...
                </>
              ) : (
                <>
                  <BookOpen size={16} />
                  Find Evidence
                </>
              )}
            </GenerateButton>
          </AssistantSection>
        )}

        {activeTab === 'improve' && (
          <AssistantSection>
            <SectionTitle>
              <TrendingUp size={16} />
              Improvement Suggestions
            </SectionTitle>
            
            <EmptyState>
              Get AI feedback on your current response to improve clarity and strength
              <br /><br />
              <i>Coming soon</i>
            </EmptyState>
          </AssistantSection>
        )}
      </Content>
    </Container>
  );
}

export default AIAssistant;

