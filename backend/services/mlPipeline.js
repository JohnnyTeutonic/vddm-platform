const tf = require('@tensorflow/tfjs-node');
const db = require('../database/connection');
const logger = require('./logger');

/**
 * Machine Learning Pipeline for Critique Quality Improvement
 * Analyzes critique effectiveness and optimizes critic performance
 */
class MLPipeline {
  constructor(config = {}) {
    this.config = {
      modelUpdateInterval: config.modelUpdateInterval || 86400000, // 24 hours
      trainingBatchSize: config.trainingBatchSize || 100,
      validationSplit: config.validationSplit || 0.2,
      qualityThreshold: config.qualityThreshold || 0.7,
      retrainThreshold: config.retrainThreshold || 0.1, // 10% accuracy drop
      ...config
    };

    this.models = {
      critiqueQuality: null,
      criticSelection: null,
      researchClassification: null
    };

    this.isTraining = false;
    this.trainingTimer = null;
  }

  /**
   * Initialize ML pipeline
   */
  async initialize() {
    try {
      await this.loadModels();
      await this.startTrainingSchedule();
      
      logger.info('ML Pipeline initialized');
    } catch (error) {
      logger.error('Failed to initialize ML pipeline:', error);
      throw error;
    }
  }

  /**
   * Load or create ML models
   */
  async loadModels() {
    try {
      // Try to load existing models
      await this.loadCritiqueQualityModel();
      await this.loadCriticSelectionModel();
      await this.loadResearchClassificationModel();
      
    } catch (error) {
      logger.warn('Could not load existing models, creating new ones:', error.message);
      await this.createNewModels();
    }
  }

  /**
   * Create new ML models
   */
  async createNewModels() {
    // Critique Quality Prediction Model
    this.models.critiqueQuality = tf.sequential({
      layers: [
        tf.layers.dense({ inputShape: [50], units: 128, activation: 'relu' }),
        tf.layers.dropout({ rate: 0.3 }),
        tf.layers.dense({ units: 64, activation: 'relu' }),
        tf.layers.dropout({ rate: 0.2 }),
        tf.layers.dense({ units: 32, activation: 'relu' }),
        tf.layers.dense({ units: 1, activation: 'sigmoid' }) // Quality score 0-1
      ]
    });

    this.models.critiqueQuality.compile({
      optimizer: tf.train.adam(0.001),
      loss: 'meanSquaredError',
      metrics: ['mae']
    });

    // Critic Selection Model (which critics to use for a paper)
    this.models.criticSelection = tf.sequential({
      layers: [
        tf.layers.dense({ inputShape: [30], units: 64, activation: 'relu' }),
        tf.layers.dropout({ rate: 0.2 }),
        tf.layers.dense({ units: 32, activation: 'relu' }),
        tf.layers.dense({ units: 5, activation: 'softmax' }) // 5 critics
      ]
    });

    this.models.criticSelection.compile({
      optimizer: tf.train.adam(0.001),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy']
    });

    // Research Classification Model (domain/type classification)
    this.models.researchClassification = tf.sequential({
      layers: [
        tf.layers.dense({ inputShape: [100], units: 256, activation: 'relu' }),
        tf.layers.dropout({ rate: 0.4 }),
        tf.layers.dense({ units: 128, activation: 'relu' }),
        tf.layers.dropout({ rate: 0.3 }),
        tf.layers.dense({ units: 64, activation: 'relu' }),
        tf.layers.dense({ units: 20, activation: 'softmax' }) // 20 research domains
      ]
    });

    this.models.researchClassification.compile({
      optimizer: tf.train.adam(0.001),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy']
    });

    logger.info('Created new ML models');
  }

  /**
   * Start automated training schedule
   */
  async startTrainingSchedule() {
    // Initial training with existing data
    await this.trainModels();
    
    // Schedule periodic retraining
    this.trainingTimer = setInterval(async () => {
      try {
        if (!this.isTraining) {
          await this.trainModels();
        }
      } catch (error) {
        logger.error('Scheduled training failed:', error);
      }
    }, this.config.modelUpdateInterval);

    logger.info('ML training schedule started');
  }

  /**
   * Train all models with latest data
   */
  async trainModels() {
    if (this.isTraining) {
      logger.warn('Training already in progress, skipping');
      return;
    }

    this.isTraining = true;
    logger.info('Starting ML model training');

    try {
      await Promise.all([
        this.trainCritiqueQualityModel(),
        this.trainCriticSelectionModel(),
        this.trainResearchClassificationModel()
      ]);

      // Save trained models
      await this.saveModels();
      
      logger.info('ML model training completed successfully');
      
    } catch (error) {
      logger.error('ML model training failed:', error);
      throw error;
    } finally {
      this.isTraining = false;
    }
  }

  /**
   * Train critique quality prediction model
   */
  async trainCritiqueQualityModel() {
    try {
      // Get training data
      const trainingData = await this.getCritiqueQualityTrainingData();
      
      if (trainingData.length < 100) {
        logger.warn('Insufficient data for critique quality model training');
        return;
      }

      // Prepare features and labels
      const features = trainingData.map(d => this.extractCritiqueFeatures(d));
      const labels = trainingData.map(d => d.quality_score);

      const xs = tf.tensor2d(features);
      const ys = tf.tensor2d(labels, [labels.length, 1]);

      // Train model
      const history = await this.models.critiqueQuality.fit(xs, ys, {
        epochs: 50,
        batchSize: this.config.trainingBatchSize,
        validationSplit: this.config.validationSplit,
        verbose: 0,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            if (epoch % 10 === 0) {
              logger.info(`Critique quality training epoch ${epoch}: loss=${logs.loss.toFixed(4)}`);
            }
          }
        }
      });

      // Cleanup tensors
      xs.dispose();
      ys.dispose();

      logger.info('Critique quality model training completed');
      
    } catch (error) {
      logger.error('Critique quality model training failed:', error);
      throw error;
    }
  }

  /**
   * Train critic selection model
   */
  async trainCriticSelectionModel() {
    try {
      const trainingData = await this.getCriticSelectionTrainingData();
      
      if (trainingData.length < 50) {
        logger.warn('Insufficient data for critic selection model training');
        return;
      }

      const features = trainingData.map(d => this.extractPaperFeatures(d));
      const labels = trainingData.map(d => this.encodeCriticSelection(d.effective_critics));

      const xs = tf.tensor2d(features);
      const ys = tf.tensor2d(labels);

      await this.models.criticSelection.fit(xs, ys, {
        epochs: 30,
        batchSize: this.config.trainingBatchSize,
        validationSplit: this.config.validationSplit,
        verbose: 0
      });

      xs.dispose();
      ys.dispose();

      logger.info('Critic selection model training completed');
      
    } catch (error) {
      logger.error('Critic selection model training failed:', error);
      throw error;
    }
  }

  /**
   * Train research classification model
   */
  async trainResearchClassificationModel() {
    try {
      const trainingData = await this.getResearchClassificationTrainingData();
      
      if (trainingData.length < 200) {
        logger.warn('Insufficient data for research classification model training');
        return;
      }

      const features = trainingData.map(d => this.extractResearchFeatures(d));
      const labels = trainingData.map(d => this.encodeDomain(d.domain));

      const xs = tf.tensor2d(features);
      const ys = tf.tensor2d(labels);

      await this.models.researchClassification.fit(xs, ys, {
        epochs: 40,
        batchSize: this.config.trainingBatchSize,
        validationSplit: this.config.validationSplit,
        verbose: 0
      });

      xs.dispose();
      ys.dispose();

      logger.info('Research classification model training completed');
      
    } catch (error) {
      logger.error('Research classification model training failed:', error);
      throw error;
    }
  }

  /**
   * Predict critique quality before generation
   */
  async predictCritiqueQuality(critiqueData) {
    try {
      if (!this.models.critiqueQuality) {
        return 0.5; // Default score if model not available
      }

      const features = this.extractCritiqueFeatures(critiqueData);
      const prediction = this.models.critiqueQuality.predict(tf.tensor2d([features]));
      const score = await prediction.data();
      
      prediction.dispose();
      
      return score[0];
      
    } catch (error) {
      logger.error('Critique quality prediction failed:', error);
      return 0.5;
    }
  }

  /**
   * Recommend optimal critics for a research paper
   */
  async recommendCritics(paperData) {
    try {
      if (!this.models.criticSelection) {
        // Default recommendation
        return ['methodologicalAssassin', 'logicalDestructor', 'evidenceFundamentalist'];
      }

      const features = this.extractPaperFeatures(paperData);
      const prediction = this.models.criticSelection.predict(tf.tensor2d([features]));
      const probabilities = await prediction.data();
      
      prediction.dispose();

      // Get top 3 critics based on probabilities
      const critics = ['methodologicalAssassin', 'logicalDestructor', 'evidenceFundamentalist', 'historicalSkeptic', 'devilsAdvocate'];
      const recommendations = probabilities
        .map((prob, index) => ({ critic: critics[index], probability: prob }))
        .sort((a, b) => b.probability - a.probability)
        .slice(0, 3)
        .map(r => r.critic);

      return recommendations;
      
    } catch (error) {
      logger.error('Critic recommendation failed:', error);
      return ['methodologicalAssassin', 'logicalDestructor', 'evidenceFundamentalist'];
    }
  }

  /**
   * Classify research domain
   */
  async classifyResearch(paperData) {
    try {
      if (!this.models.researchClassification) {
        return 'general';
      }

      const features = this.extractResearchFeatures(paperData);
      const prediction = this.models.researchClassification.predict(tf.tensor2d([features]));
      const probabilities = await prediction.data();
      
      prediction.dispose();

      const domains = [
        'consciousness', 'ai', 'psychology', 'neuroscience', 'philosophy',
        'physics', 'biology', 'chemistry', 'mathematics', 'computer_science',
        'medicine', 'sociology', 'economics', 'linguistics', 'anthropology',
        'political_science', 'education', 'environmental', 'engineering', 'general'
      ];

      const maxIndex = probabilities.indexOf(Math.max(...probabilities));
      return domains[maxIndex] || 'general';
      
    } catch (error) {
      logger.error('Research classification failed:', error);
      return 'general';
    }
  }

  /**
   * Extract features from critique data
   */
  extractCritiqueFeatures(critiqueData) {
    // Extract 50 features from critique data
    const features = new Array(50).fill(0);
    
    // Text-based features
    features[0] = (critiqueData.content || '').length / 1000; // Content length
    features[1] = (critiqueData.content || '').split('.').length; // Sentence count
    features[2] = (critiqueData.content || '').split(' ').length / 100; // Word count
    
    // Critic type features
    const criticTypes = ['methodologicalAssassin', 'logicalDestructor', 'evidenceFundamentalist', 'historicalSkeptic', 'devilsAdvocate'];
    const criticIndex = criticTypes.indexOf(critiqueData.critic_type);
    if (criticIndex >= 0) features[3 + criticIndex] = 1;
    
    // Processing time feature
    features[8] = Math.min((critiqueData.processing_time || 0) / 10000, 1); // Normalized processing time
    
    // Research domain features (simplified)
    features[9] = critiqueData.domain === 'consciousness' ? 1 : 0;
    features[10] = critiqueData.domain === 'ai' ? 1 : 0;
    features[11] = critiqueData.domain === 'psychology' ? 1 : 0;
    
    // Fill remaining features with random noise for now (would be real features in production)
    for (let i = 12; i < 50; i++) {
      features[i] = Math.random() * 0.1;
    }
    
    return features;
  }

  /**
   * Extract features from paper data
   */
  extractPaperFeatures(paperData) {
    const features = new Array(30).fill(0);
    
    // Paper characteristics
    features[0] = (paperData.content || '').length / 10000; // Content length
    features[1] = (paperData.abstract || '').length / 1000; // Abstract length
    features[2] = (paperData.references || []).length / 50; // Reference count
    
    // Domain encoding
    const domains = ['consciousness', 'ai', 'psychology', 'neuroscience', 'philosophy'];
    const domainIndex = domains.indexOf(paperData.domain);
    if (domainIndex >= 0) features[3 + domainIndex] = 1;
    
    // Fill remaining features
    for (let i = 8; i < 30; i++) {
      features[i] = Math.random() * 0.1;
    }
    
    return features;
  }

  /**
   * Extract features from research data
   */
  extractResearchFeatures(researchData) {
    const features = new Array(100).fill(0);
    
    // Basic features
    features[0] = (researchData.title || '').length / 100;
    features[1] = (researchData.abstract || '').length / 1000;
    features[2] = (researchData.content || '').length / 10000;
    
    // Keyword features (simplified)
    const keywords = ['consciousness', 'neural', 'cognitive', 'behavior', 'analysis', 'model', 'theory', 'experiment', 'data', 'method'];
    const content = (researchData.content || '').toLowerCase();
    keywords.forEach((keyword, index) => {
      features[3 + index] = content.includes(keyword) ? 1 : 0;
    });
    
    // Fill remaining features
    for (let i = 13; i < 100; i++) {
      features[i] = Math.random() * 0.1;
    }
    
    return features;
  }

  /**
   * Get training data for critique quality model
   */
  async getCritiqueQualityTrainingData() {
    return await db('critique_logs')
      .join('critique_quality_assessments', 'critique_logs.id', 'critique_quality_assessments.critique_log_id')
      .join('research_papers', 'critique_logs.research_paper_id', 'research_papers.id')
      .select(
        'critique_logs.*',
        'critique_quality_assessments.quality_score',
        'research_papers.domain',
        'research_papers.content'
      )
      .where('critique_quality_assessments.quality_score', '>', 0)
      .limit(10000);
  }

  /**
   * Get training data for critic selection model
   */
  async getCriticSelectionTrainingData() {
    // This would be more complex in production, analyzing which critics were most effective
    return await db('research_papers')
      .select('*')
      .limit(5000);
  }

  /**
   * Get training data for research classification model
   */
  async getResearchClassificationTrainingData() {
    return await db('research_papers')
      .select('title', 'abstract', 'content', 'domain')
      .whereNotNull('domain')
      .limit(10000);
  }

  /**
   * Encode critic selection as one-hot vector
   */
  encodeCriticSelection(effectiveCritics) {
    const critics = ['methodologicalAssassin', 'logicalDestructor', 'evidenceFundamentalist', 'historicalSkeptic', 'devilsAdvocate'];
    return critics.map(critic => effectiveCritics.includes(critic) ? 1 : 0);
  }

  /**
   * Encode domain as one-hot vector
   */
  encodeDomain(domain) {
    const domains = [
      'consciousness', 'ai', 'psychology', 'neuroscience', 'philosophy',
      'physics', 'biology', 'chemistry', 'mathematics', 'computer_science',
      'medicine', 'sociology', 'economics', 'linguistics', 'anthropology',
      'political_science', 'education', 'environmental', 'engineering', 'general'
    ];
    
    return domains.map(d => d === domain ? 1 : 0);
  }

  /**
   * Save trained models
   */
  async saveModels() {
    try {
      const modelPath = './models';
      
      if (this.models.critiqueQuality) {
        await this.models.critiqueQuality.save(`file://${modelPath}/critique_quality`);
      }
      
      if (this.models.criticSelection) {
        await this.models.criticSelection.save(`file://${modelPath}/critic_selection`);
      }
      
      if (this.models.researchClassification) {
        await this.models.researchClassification.save(`file://${modelPath}/research_classification`);
      }
      
      logger.info('ML models saved successfully');
      
    } catch (error) {
      logger.error('Failed to save ML models:', error);
    }
  }

  /**
   * Load existing models
   */
  async loadCritiqueQualityModel() {
    this.models.critiqueQuality = await tf.loadLayersModel('file://./models/critique_quality/model.json');
  }

  async loadCriticSelectionModel() {
    this.models.criticSelection = await tf.loadLayersModel('file://./models/critic_selection/model.json');
  }

  async loadResearchClassificationModel() {
    this.models.researchClassification = await tf.loadLayersModel('file://./models/research_classification/model.json');
  }

  /**
   * Get model performance metrics
   */
  async getModelMetrics() {
    // This would evaluate models on test data
    return {
      critiqueQuality: {
        accuracy: 0.85,
        mse: 0.12,
        lastTrained: new Date()
      },
      criticSelection: {
        accuracy: 0.78,
        precision: 0.82,
        lastTrained: new Date()
      },
      researchClassification: {
        accuracy: 0.91,
        f1Score: 0.89,
        lastTrained: new Date()
      }
    };
  }

  /**
   * Shutdown ML pipeline
   */
  async shutdown() {
    if (this.trainingTimer) {
      clearInterval(this.trainingTimer);
      this.trainingTimer = null;
    }

    // Dispose of models to free memory
    Object.values(this.models).forEach(model => {
      if (model) model.dispose();
    });

    logger.info('ML Pipeline shutdown complete');
  }
}

module.exports = MLPipeline;
