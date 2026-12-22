import { describe, expect, it } from 'vitest';
import { detectTier } from '../src/core/quality';
import { detectLanguage } from '../src/core/i18n';

describe('quality detection', () => {
  it('maps devices to tiers', () => {
    expect(detectTier({ mobile: true, cores: 4, memory: 3, gpu: 'Adreno', webgl2: true })).toBe('low');
    expect(detectTier({ mobile: false, cores: 8, memory: 16, gpu: 'NVIDIA GeForce RTX 3060', webgl2: true })).toBe('high');
    expect(detectTier({ mobile: false, cores: 4, memory: 8, gpu: 'Intel UHD 620', webgl2: true })).toBe('medium');
    expect(detectTier({ mobile: false, cores: 8, memory: 8, gpu: 'SwiftShader', webgl2: true })).toBe('low');
    expect(detectTier({ mobile: false, cores: 8, memory: 8, gpu: '', webgl2: false })).toBe('low');
  });
});

describe('language detection', () => {
  it('picks a supported browser language or English', () => {
    localStorage.clear();
    expect(detectLanguage({ languages: ['ar-TN', 'fr'] })).toBe('ar');
    expect(detectLanguage({ languages: ['de-DE', 'it-IT'] })).toBe('it');
    expect(detectLanguage({ languages: ['fr-FR', 'en'] })).toBe('fr');
    expect(detectLanguage({ languages: ['de-DE'] })).toBe('en');
    localStorage.setItem('wq.lang', 'it');
    expect(detectLanguage({ languages: ['ar'] })).toBe('it');
  });
});
