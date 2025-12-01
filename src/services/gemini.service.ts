import { Injectable } from '@angular/core';
import { GoogleGenAI, GenerateContentResponse } from '@google/genai';

@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    // This is a placeholder for the API key.
    // In a real Applet environment, process.env.API_KEY would be available.
    // For this simulation, we use a placeholder. The app logic doesn't depend on a real key.
    const apiKey = (window as any).process?.env?.API_KEY ?? 'YOUR_API_KEY_PLACEHOLDER';
    this.ai = new GoogleGenAI({ apiKey });
  }

  async generateMockResponse(modelName: string, userPrompt: string): Promise<string> {
    const prompt = `You are an AI assistant simulating the behavior of the Hugging Face model named "${modelName}". 
    Your personality and response style should reflect what a user might expect from such a model.
    Provide a concise, plausible response to the following user prompt. Do not break character or mention that you are a simulation.

    User Prompt: "${userPrompt}"`;
    
    try {
      if (!this.ai.apiKey || this.ai.apiKey === 'YOUR_API_KEY_PLACEHOLDER') {
          console.warn("Gemini API key is not set. Returning a mocked response.");
          return this.getDelayedMockResponse(modelName, userPrompt);
      }

      const response: GenerateContentResponse = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });
      return response.text;
    } catch (error) {
      console.error('Error calling Gemini API:', error);
      console.warn("Falling back to a mocked response due to Gemini API error.");
      return this.getDelayedMockResponse(modelName, userPrompt);
    }
  }
  
  private getDelayedMockResponse(modelName: string, userPrompt: string): Promise<string> {
      return new Promise(resolve => {
          setTimeout(() => {
              const mock = `(Simulated response from ${modelName}):\n\nHello! As an AI, I've processed your request: "${userPrompt.substring(0, 50)}...". Based on my simulated capabilities, here is a plausible answer. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.`;
              resolve(mock);
          }, 1200);
      });
  }
}
