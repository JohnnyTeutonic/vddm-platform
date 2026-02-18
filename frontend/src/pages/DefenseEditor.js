import React, { useState } from 'react';
import styled from 'styled-components';
import { useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import {
  Shield,
  Save,
  Brain,
  BookOpen,
  Plus,
  X,
  Sparkles,
  TestTube
} from 'lucide-react';

// API imports
import { createDefense, testDefenseResponse } from '../services/api';

// Component imports
import AIAssistant from '../components/AIAssistant';
import LoadingSpinner from '../components/LoadingSpinner';

const Container = styled.div`
  display: grid;
  grid-template-columns: 1fr 350px;
  gap: ${props => props.theme.spacing.xl};

  @media (max-width: ${props => props.theme.breakpoints.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const MainEditor = styled.div``;

const Header = styled.div`
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const Title = styled.h2`
  font-size: 1.5rem;
  font-weight: 600;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.sm};
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
`;

const Description = styled.p`
  color: ${props => props.theme.colors.textSecondary};
  line-height: 1.6;
`;

const FormSection = styled.div`
  margin-bottom: ${props => props.theme.spacing.xl};
`;

const Label = styled.label`
  display: block;
  font-weight: 600;
  font-size: 0.9rem;
  color: ${props => props.theme.colors.text};
  margin-bottom: ${props => props.theme.spacing.sm};
`;

const Input = styled.input`
  width: 100%;
  padding: ${props => props.theme.spacing.md};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 1rem;
  transition: all 0.2s ease;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px ${props => props.theme.colors.primary}20;
  }
`;

const Select = styled.select`
  width: 100%;
  padding: ${props => props.theme.spacing.md};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 1rem;
  background: white;
  transition: all 0.2s ease;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px ${props => props.theme.colors.primary}20;
  }
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 200px;
  padding: ${props => props.theme.spacing.md};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  font-size: 1rem;
  font-family: inherit;
  line-height: 1.6;
  resize: vertical;
  transition: all 0.2s ease;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px ${props => props.theme.colors.primary}20;
  }
`;

const ObjectionBox = styled.div`
  padding: ${props => props.theme.spacing.lg};
  background: ${props => props.theme.colors.surface};
  border-left: 4px solid ${props => props.theme.colors.error};
  border-radius: 0.5rem;
  margin-bottom: ${props => props.theme.spacing.lg};
`;

const ObjectionLabel = styled.div`
  font-weight: 600;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: ${props => props.theme.colors.error};
  margin-bottom: ${props => props.theme.spacing.sm};
`;

const ObjectionText = styled.p`
  color: ${props => props.theme.colors.text};
  line-height: 1.6;
`;

const CitationList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${props => props.theme.spacing.md};
`;

const CitationItem = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  padding: ${props => props.theme.spacing.md};
  background: ${props => props.theme.colors.surface};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 0.5rem;
`;

const CitationInput = styled(Input)`
  flex: 1;
  margin-bottom: 0;
`;

const CitationTypeSelect = styled(Select)`
  width: 150px;
  margin-bottom: 0;
`;

const IconButton = styled.button`
  width: 2.5rem;
  height: 2.5rem;
  border: none;
  background: ${props => props.danger ? props.theme.colors.error : props.theme.colors.surface};
  color: ${props => props.danger ? 'white' : props.theme.colors.textSecondary};
  border-radius: 0.375rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;

  &:hover {
    background: ${props => props.danger ? props.theme.colors.error + 'dd' : props.theme.colors.primary};
    color: white;
  }
`;

const AddButton = styled.button`
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};
  padding: ${props => props.theme.spacing.sm} ${props => props.theme.spacing.md};
  background: ${props => props.theme.colors.surface};
  border: 2px dashed ${props => props.theme.colors.border};
  border-radius: 0.5rem;
  color: ${props => props.theme.colors.textSecondary};
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    color: ${props => props.theme.colors.primary};
  }
`;

const ConfidenceSlider = styled.input`
  width: 100%;
  height: 0.5rem;
  border-radius: 0.25rem;
  background: ${props => props.theme.colors.border};
  outline: none;
  -webkit-appearance: none;

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    background: ${props => props.theme.colors.primary};
    cursor: pointer;
  }

  &::-moz-range-thumb {
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    background: ${props => props.theme.colors.primary};
    cursor: pointer;
    border: none;
  }
`;

const ConfidenceValue = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: ${props => props.theme.spacing.sm};
  font-size: 0.9rem;
  color: ${props => props.theme.colors.textSecondary};
`;

const ConfidenceDisplay = styled.span`
  font-weight: 600;
  color: ${props => props.theme.colors.primary};
`;

const Actions = styled.div`
  display: flex;
  gap: ${props => props.theme.spacing.md};
  margin-top: ${props => props.theme.spacing.xl};
`;

const Button = styled.button`
  padding: ${props => props.theme.spacing.md} ${props => props.theme.spacing.xl};
  background: ${props => props.primary ? props.theme.colors.primary : props.theme.colors.surface};
  color: ${props => props.primary ? 'white' : props.theme.colors.text};
  border: ${props => props.primary ? 'none' : `2px solid ${props.theme.colors.border}`};
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: ${props => props.theme.spacing.sm};

  &:hover:not(:disabled) {
    background: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.primary};
    color: white;
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
  }
`;

function DefenseEditor({ paperId, paper, initialObjection }) {
  const queryClient = useQueryClient();
  
  const [formData, setFormData] = useState({
    objection_category: initialObjection?.category || 'philosophical',
    objection_text: initialObjection?.text || '',
    response_text: '',
    confidence_level: 0.8,
    objection_keywords: [],
    supporting_evidence: []
  });

  const [newKeyword, setNewKeyword] = useState('');
  const [showAIAssistant, setShowAIAssistant] = useState(true);

  const createMutation = useMutation(
    (data) => createDefense(paperId, data),
    {
      onSuccess: () => {
        toast.success('Defense entry created successfully!');
        queryClient.invalidateQueries(['defenses', paperId]);
        // Reset form
        setFormData({
          objection_category: 'philosophical',
          objection_text: '',
          response_text: '',
          confidence_level: 0.8,
          objection_keywords: [],
          supporting_evidence: []
        });
      },
      onError: (error) => {
        toast.error('Failed to create defense entry');
      }
    }
  );

  const testMutation = useMutation(
    (data) => testDefenseResponse(paperId, data),
    {
      onSuccess: (data) => {
        toast.success(`Defense quality score: ${(data.quality_score * 100).toFixed(0)}%`);
      },
      onError: (error) => {
        toast.error('Failed to test defense response');
      }
    }
  );

  const handleChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleAddKeyword = () => {
    if (newKeyword.trim()) {
      handleChange('objection_keywords', [...formData.objection_keywords, newKeyword.trim()]);
      setNewKeyword('');
    }
  };

  const handleRemoveKeyword = (index) => {
    handleChange('objection_keywords', formData.objection_keywords.filter((_, i) => i !== index));
  };

  const handleAddCitation = () => {
    handleChange('supporting_evidence', [
      ...formData.supporting_evidence,
      { type: 'empirical', citation: '' }
    ]);
  };

  const handleUpdateCitation = (index, field, value) => {
    const updated = [...formData.supporting_evidence];
    updated[index][field] = value;
    handleChange('supporting_evidence', updated);
  };

  const handleRemoveCitation = (index) => {
    handleChange('supporting_evidence', formData.supporting_evidence.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    if (!formData.objection_text.trim()) {
      toast.error('Please enter the objection text');
      return;
    }
    if (!formData.response_text.trim()) {
      toast.error('Please enter your defense response');
      return;
    }

    createMutation.mutate(formData);
  };

  const handleTest = () => {
    if (!formData.response_text.trim()) {
      toast.error('Please enter your defense response to test');
      return;
    }

    testMutation.mutate({
      objection: formData.objection_text,
      response: formData.response_text
    });
  };

  const handleAIAssist = (suggestion) => {
    handleChange('response_text', formData.response_text + '\n\n' + suggestion);
  };

  return (
    <Container>
      <MainEditor>
        <Header>
          <Title>
            <Shield size={24} />
            Create Defense Response
          </Title>
          <Description>
            Craft a comprehensive response to this objection with supporting evidence and citations.
          </Description>
        </Header>

        {initialObjection && (
          <ObjectionBox>
            <ObjectionLabel>Objection to Address</ObjectionLabel>
            <ObjectionText>{initialObjection.text}</ObjectionText>
          </ObjectionBox>
        )}

        <FormSection>
          <Label>Category</Label>
          <Select
            value={formData.objection_category}
            onChange={(e) => handleChange('objection_category', e.target.value)}
          >
            <option value="philosophical">Philosophical</option>
            <option value="methodological">Methodological</option>
            <option value="empirical">Empirical</option>
            <option value="logical">Logical</option>
          </Select>
        </FormSection>

        <FormSection>
          <Label>Objection / Criticism</Label>
          <TextArea
            value={formData.objection_text}
            onChange={(e) => handleChange('objection_text', e.target.value)}
            placeholder="Enter the objection or criticism to address..."
          />
        </FormSection>

        <FormSection>
          <Label>Your Defense Response</Label>
          <TextArea
            value={formData.response_text}
            onChange={(e) => handleChange('response_text', e.target.value)}
            placeholder="Craft your comprehensive defense response here..."
            style={{ minHeight: '300px' }}
          />
        </FormSection>

        <FormSection>
          <Label>Keywords</Label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
            {formData.objection_keywords.map((keyword, index) => (
              <div
                key={index}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.25rem 0.75rem',
                  background: '#f3f4f6',
                  borderRadius: '1rem',
                  fontSize: '0.875rem'
                }}
              >
                {keyword}
                <button
                  onClick={() => handleRemoveKeyword(index)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '0',
                    display: 'flex'
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Input
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleAddKeyword()}
              placeholder="Add keyword..."
            />
            <Button onClick={handleAddKeyword}>
              <Plus size={18} />
              Add
            </Button>
          </div>
        </FormSection>

        <FormSection>
          <Label>Supporting Evidence & Citations</Label>
          <CitationList>
            {formData.supporting_evidence.map((citation, index) => (
              <CitationItem key={index}>
                <CitationTypeSelect
                  value={citation.type}
                  onChange={(e) => handleUpdateCitation(index, 'type', e.target.value)}
                >
                  <option value="empirical">Empirical</option>
                  <option value="logical">Logical</option>
                  <option value="precedent">Precedent</option>
                  <option value="theoretical">Theoretical</option>
                </CitationTypeSelect>
                <CitationInput
                  value={citation.citation}
                  onChange={(e) => handleUpdateCitation(index, 'citation', e.target.value)}
                  placeholder="Enter citation (e.g., Author, Year, Title)"
                />
                <IconButton danger onClick={() => handleRemoveCitation(index)}>
                  <X size={18} />
                </IconButton>
              </CitationItem>
            ))}
          </CitationList>
          <AddButton onClick={handleAddCitation}>
            <Plus size={18} />
            Add Citation
          </AddButton>
        </FormSection>

        <FormSection>
          <Label>Confidence Level</Label>
          <ConfidenceSlider
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={formData.confidence_level}
            onChange={(e) => handleChange('confidence_level', parseFloat(e.target.value))}
          />
          <ConfidenceValue>
            <span>Low Confidence</span>
            <ConfidenceDisplay>{(formData.confidence_level * 100).toFixed(0)}%</ConfidenceDisplay>
            <span>High Confidence</span>
          </ConfidenceValue>
        </FormSection>

        <Actions>
          <Button 
            primary 
            onClick={handleSave}
            disabled={createMutation.isLoading}
          >
            {createMutation.isLoading ? (
              <LoadingSpinner size={18} />
            ) : (
              <Save size={18} />
            )}
            Save Defense
          </Button>
          <Button onClick={handleTest} disabled={testMutation.isLoading}>
            {testMutation.isLoading ? (
              <LoadingSpinner size={18} />
            ) : (
              <TestTube size={18} />
            )}
            Test Response
          </Button>
        </Actions>
      </MainEditor>

      {showAIAssistant && (
        <AIAssistant
          objection={formData.objection_text}
          currentResponse={formData.response_text}
          onSuggest={handleAIAssist}
        />
      )}
    </Container>
  );
}

export default DefenseEditor;

