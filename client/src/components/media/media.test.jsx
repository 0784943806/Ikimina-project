import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Avatar, { getInitials } from './Avatar.jsx';
import GroupEmblem, { getEmblemVariant } from './GroupEmblem.jsx';
import Illustration from './Illustration.jsx';
import { EmptyState } from '../ui.jsx';

describe('media components', () => {
  it('derives two initials from the first and last name', () => {
    expect(getInitials('Aline Uwase')).toBe('AU');
    expect(getInitials('Aline')).toBe('AL');
    expect(getInitials('')).toBe('?');
  });

  it('renders initials when no photo is available', () => {
    render(<Avatar name="Aline Uwase" />);
    expect(screen.getByText('AU')).toBeInTheDocument();
  });

  it('renders a photo with an accessible label when provided', () => {
    render(<Avatar name="Aline Uwase" src="/media/aline.jpg" alt="Aline Uwase" />);
    expect(screen.getByRole('img', { name: 'Aline Uwase' })).toHaveAttribute('src', '/media/aline.jpg');
  });

  it('falls back to initials when a photo fails to load', () => {
    render(<Avatar name="Aline Uwase" src="/media/missing.jpg" alt="Aline Uwase" />);
    fireEvent.error(screen.getByRole('img', { name: 'Aline Uwase' }));
    expect(screen.getByText('AU')).toBeInTheDocument();
  });

  it('gives the same group seed the same emblem variant', () => {
    const variant = getEmblemVariant('group-123');
    expect(getEmblemVariant('group-123')).toBe(variant);
    expect(variant).toBeGreaterThanOrEqual(0);
    expect(variant).toBeLessThan(6);
  });

  it('renders deterministic group initials', () => {
    render(<GroupEmblem name="Umoja Savings" seed="group-123" />);
    expect(screen.getByText('US')).toBeInTheDocument();
  });

  it('exposes a group emblem label when requested', () => {
    render(<GroupEmblem name="Umoja Savings" seed="group-123" label="Umoja Savings emblem" />);
    expect(screen.getByRole('img', { name: 'Umoja Savings emblem' })).toBeInTheDocument();
  });

  it('renders a registered illustration', () => {
    render(<Illustration name="authCommunity" alt="Community savings" />);
    expect(screen.getByRole('img', { name: 'Community savings' }).tagName).toBe('IMG');
  });

  it('keeps the empty state icon fallback when no illustration is supplied', () => {
    const { container } = render(<EmptyState title="No items" description="Nothing here yet." />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('No items')).toBeInTheDocument();
  });

  it('renders a purpose-designed empty state illustration', () => {
    const { container } = render(<EmptyState title="No items" illustration="authCommunity" />);
    expect(container.querySelector('img')).not.toBeNull();
  });
});
