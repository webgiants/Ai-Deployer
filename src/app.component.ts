import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GeminiService } from './services/gemini.service';

interface Model {
  id: string;
  name: string;
  url: string;
  status: 'Not Deployed' | 'Deploying' | 'Deployed';
  apiKey?: string;
  domain?: string;
  isDeploying: boolean;
  // Performance stats
  requests: number;
  errors: number;
  avgLatency: number;
}

type FilterStatus = 'All' | 'Deployed' | 'Not Deployed';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule],
})
export class AppComponent {
  private geminiService = inject(GeminiService);

  newModelUrl = signal('https://huggingface.co/mistralai/Mistral-7B-Instruct-v0.2');
  newModelToken = signal('');

  models = signal<Model[]>([
    { id: '1', name: 'google/gemma-7b', url: 'https://huggingface.co/google/gemma-7b', status: 'Not Deployed', isDeploying: false, requests: 0, errors: 0, avgLatency: 0 },
    { id: '2', name: 'meta-llama/Llama-2-7b-chat-hf', url: 'https://huggingface.co/meta-llama/Llama-2-7b-chat-hf', status: 'Not Deployed', isDeploying: false, requests: 0, errors: 0, avgLatency: 0 },
  ]);

  isDownloading = signal(false);
  
  testModel = signal<Model | null>(null);
  testApiKeyInput = signal('');
  testPrompt = signal('Write a short story about a robot who discovers music.');
  isTesting = signal(false);
  testOutput = signal('');
  testError = signal('');
  generalError = signal('');

  // Search and Filter
  searchTerm = signal('');
  filterStatus = signal<FilterStatus>('All');

  filteredModels = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const status = this.filterStatus();
    return this.models().filter(model => {
      const nameMatch = model.name.toLowerCase().includes(term);
      const statusMatch = status === 'All' || model.status === status;
      return nameMatch && statusMatch;
    });
  });

  addModel() {
    this.generalError.set('');
    const url = this.newModelUrl();
    if (!this.isValidHuggingFaceUrl(url)) {
      this.generalError.set('Invalid Hugging Face model URL. It should be like "https://huggingface.co/org/model".');
      return;
    }

    const modelName = url.replace('https://huggingface.co/', '');
    if (this.models().some(m => m.name === modelName)) {
      this.generalError.set('This model has already been added.');
      return;
    }
    
    this.isDownloading.set(true);
    setTimeout(() => {
      const newModel: Model = {
        id: crypto.randomUUID(),
        name: modelName,
        url: url,
        status: 'Not Deployed',
        isDeploying: false,
        requests: 0,
        errors: 0,
        avgLatency: 0,
      };
      this.models.update(currentModels => [...currentModels, newModel]);
      this.newModelUrl.set('');
      this.newModelToken.set('');
      this.isDownloading.set(false);
    }, 1500);
  }

  deployModel(modelToDeploy: Model) {
    this.models.update(models =>
      models.map(m =>
        m.id === modelToDeploy.id ? { ...m, status: 'Deploying', isDeploying: true } : m
      )
    );

    setTimeout(() => {
      this.models.update(models =>
        models.map(m =>
          m.id === modelToDeploy.id ? { 
            ...m, 
            status: 'Deployed', 
            isDeploying: false, 
            apiKey: `sk-${crypto.randomUUID()}`,
            domain: `https://${m.name.split('/')[1]}.ai-api.dev`,
            requests: 0,
            errors: 0,
            avgLatency: 0,
          } : m
        )
      );
    }, 2500);
  }

  undeployModel(modelToUndeploy: Model) {
     this.models.update(models =>
      models.map(m =>
        m.id === modelToUndeploy.id ? { 
          ...m, 
          status: 'Not Deployed', 
          apiKey: undefined,
          domain: undefined,
          requests: 0,
          errors: 0,
          avgLatency: 0,
        } : m
      )
    );
  }

  deleteModel(modelId: string) {
    if (confirm('Are you sure you want to delete this model? This action cannot be undone.')) {
      this.models.update(models => models.filter(m => m.id !== modelId));
    }
  }
  
  selectTestModel(model: Model) {
    this.testModel.set(model);
    this.testApiKeyInput.set('');
    this.testOutput.set('');
    this.testError.set('');
  }

  closeTestPanel() {
    this.testModel.set(null);
  }

  async runTest() {
    this.testError.set('');
    const model = this.testModel();
    if (!model || !this.testPrompt() || !this.testApiKeyInput()) {
        this.testError.set('Please select a model, provide an API key and a prompt.');
        return;
    }
    
    if (model.apiKey !== this.testApiKeyInput()) {
        this.testError.set('The provided API key is incorrect for the selected model.');
        return;
    }

    this.isTesting.set(true);
    this.testOutput.set('');
    const startTime = performance.now();

    try {
        if (Math.random() < 0.1) { // 10% chance to simulate an error
          throw new Error("Simulated API error: Request timed out.");
        }
        const response = await this.geminiService.generateMockResponse(model.name, this.testPrompt());
        this.testOutput.set(response);
        this.updateModelStats(model.id, performance.now() - startTime, false);
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'Failed to get a response from the AI model.';
        this.testError.set(errorMessage);
        this.updateModelStats(model.id, performance.now() - startTime, true);
    } finally {
        this.isTesting.set(false);
    }
  }

  updateModelStats(modelId: string, latency: number, isError: boolean) {
    this.models.update(models =>
      models.map(m => {
        if (m.id === modelId) {
          const newRequests = m.requests + 1;
          const newErrors = isError ? m.errors + 1 : m.errors;
          const newAvgLatency = ((m.avgLatency * m.requests) + latency) / newRequests;
          return {
            ...m,
            requests: newRequests,
            errors: newErrors,
            avgLatency: newAvgLatency,
          };
        }
        return m;
      })
    );
  }

  isValidHuggingFaceUrl(url: string): boolean {
    const pattern = /^https:\/\/huggingface\.co\/[a-zA-Z0-9\-_]+\/[a-zA-Z0-9\-_.]+$/;
    return pattern.test(url);
  }
  
  copyToClipboard(text: string | undefined) {
    if (!text) return;
    navigator.clipboard.writeText(text);
  }

  updateSearchTerm(event: Event) {
    const input = event.target as HTMLInputElement;
    this.searchTerm.set(input.value);
  }

  setFilterStatus(status: FilterStatus) {
    this.filterStatus.set(status);
  }
}