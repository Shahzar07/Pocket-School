import type { CSSProperties } from 'react';

/**
 * AI Studio palette. The same graphite ramp as the dashboard, so the two
 * places read as one product. Ink blue marks the accent only.
 */
export function studioCssVars(light: boolean): CSSProperties {
  if (light) {
    return {
      '--studio-bg': '#fafafa',
      '--studio-surface': '#ffffff',
      '--studio-surface-hover': '#f0f1f3',
      '--studio-raised': '#f0f1f3',
      '--studio-border': '#d3d6dc',
      '--studio-border-soft': '#e9eaed',
      '--studio-text': '#15171b',
      '--studio-dim': '#626874',
      '--studio-faint': '#8a8f9a',
      '--studio-accent-text': '#0a64b0',
      '--studio-fill': '#e9eaed',
      '--studio-ink': '#15171b',
      '--studio-hero': '#f0f1f3',
      '--studio-sidebar': '#f6f6f7',
      '--background': '#fafafa',
      '--foreground': '#15171b',
      '--card': '#ffffff',
      '--card-foreground': '#15171b',
      '--muted': '#f0f1f3',
      '--muted-foreground': '#626874',
      '--border': '#e2e4e8',
      '--input': '#d3d6dc',
      '--sidebar': '#f6f6f7',
      '--sidebar-foreground': '#15171b',
      '--sidebar-border': '#e9eaed',
      '--secondary-foreground': '#15171b',
      colorScheme: 'light',
    } as CSSProperties;
  }
  return {
    '--studio-bg': '#0e0f11',
    '--studio-surface': '#16171a',
    '--studio-surface-hover': '#1c1d21',
    '--studio-raised': '#1c1d21',
    '--studio-border': '#3a3d44',
    '--studio-border-soft': '#25272c',
    '--studio-text': '#ededef',
    '--studio-dim': '#a1a5ae',
    '--studio-faint': '#737781',
    '--studio-accent-text': '#6aaef0',
    '--studio-fill': '#25272c',
    '--studio-ink': '#ededef',
    '--studio-hero': '#1c1d21',
    '--studio-sidebar': '#121315',
    '--background': '#0e0f11',
    '--foreground': '#ededef',
    '--card': '#16171a',
    '--card-foreground': '#ededef',
    '--muted': '#1c1d21',
    '--muted-foreground': '#a1a5ae',
    '--border': '#25272c',
    '--input': '#3a3d44',
    '--sidebar': '#121315',
    '--sidebar-foreground': '#ededef',
    '--sidebar-border': '#25272c',
    '--secondary-foreground': '#ededef',
    colorScheme: 'dark',
  } as CSSProperties;
}
