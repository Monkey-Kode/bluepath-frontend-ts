import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KEY_STEPS } from '@/lib/mapProjects/shading';
import MapKey from './MapKey';

describe('MapKey (FR-003, AC-2.2)', () => {
  it("colors its title with the legend's text color", () => {
    // tailwind-merge reads the theme's text-micro size as a color, so the color sits apart.
    render(<MapKey />);
    expect(screen.getByText('Project density')).toHaveClass('text-legend');
  });

  it('runs from the base land at "Lower" to the darkest shade at "Higher" (D-57, D-60)', () => {
    const { container } = render(<MapKey />);
    expect(screen.getByText('Project density')).toBeVisible();

    const steps = [...container.querySelectorAll('span[style]')];
    expect(steps).toHaveLength(KEY_STEPS.length);
    for (const [i, step] of steps.entries()) {
      expect(step).toHaveStyle({ backgroundColor: KEY_STEPS[i] });
    }

    const [first, last] = [
      screen.getByText('Lower'),
      screen.getByText('Higher'),
    ];
    const bar = steps[0].parentElement as Element;
    const before = Node.DOCUMENT_POSITION_PRECEDING;
    expect(bar.compareDocumentPosition(first) & before).toBeTruthy();
    expect(last.compareDocumentPosition(bar) & before).toBeTruthy();
  });

  it('shows no numbers, because the shades scale to the busiest state', () => {
    const { container } = render(<MapKey />);
    expect(container).not.toHaveTextContent(/\d/);
  });
});
