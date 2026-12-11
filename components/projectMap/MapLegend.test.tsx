import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CATEGORIES } from '@/lib/categories';
import { idle, type Selection } from '@/lib/mapProjects/selection';
import { PIPELINE_SHADE } from '@/lib/mapProjects/shading';
import { contrast, luminance } from '@/test/contrast';
import MapLegend from './MapLegend';

const entries = () =>
  within(
    screen.getByRole('list', { name: 'Filter the map by category' }),
  ).getAllByRole('button');

const entry = (name: string) => screen.getByRole('button', { name });

const show = (selection: Selection, onPick = vi.fn()) => {
  render(<MapLegend selection={selection} onPick={onPick} />);
  return onPick;
};

describe('MapLegend entries (AC-2.3)', () => {
  it('lists the four categories in legend order, each as a button', () => {
    show(idle);
    // Solar leads and Energy Efficiency comes last, at the client's request (Nov 19).
    const names = ['Solar', 'Battery', 'Solar + Battery', 'Energy Efficiency'];
    expect(entries()).toHaveLength(names.length);
    for (const [i, button] of entries().entries()) {
      expect(button).toHaveAccessibleName(names[i]);
    }
  });

  it('colors each swatch from the definition that the markers read', () => {
    show(idle);
    for (const [i, button] of entries().entries()) {
      const swatch = button.querySelector('[aria-hidden="true"]');
      expect(swatch).toHaveStyle({ backgroundColor: CATEGORIES[i].color });
    }
  });
});

describe('MapLegend states (AC-2.4, AC-2.5, AC-2.8)', () => {
  it('presses no entry before any selection', () => {
    show(idle);
    for (const button of entries()) {
      expect(button).toHaveAttribute('aria-pressed', 'false');
      expect(button).toHaveAttribute('data-look', 'normal');
    }
  });

  it('presses and raises only the filter entry, and fades the rest', () => {
    show({ filter: 'solar', project: null });
    expect(entry('Solar')).toHaveAttribute('aria-pressed', 'true');
    expect(entry('Solar')).toHaveAttribute('data-look', 'filter');
    for (const name of ['Energy Efficiency', 'Solar + Battery', 'Battery']) {
      expect(entry(name)).toHaveAttribute('aria-pressed', 'false');
      expect(entry(name)).toHaveAttribute('data-look', 'faded');
    }
  });

  it("bolds a picked project's category without pressing it", () => {
    show({ filter: null, project: { id: 'a', category: 'bess' } });
    expect(entry('Battery')).toHaveAttribute('data-look', 'match');
    expect(entry('Solar')).toHaveAttribute('data-look', 'faded');
    for (const button of entries()) {
      expect(button).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('reports a pick by pointer, Enter, and Space', async () => {
    const user = userEvent.setup();
    const onPick = show(idle);
    await user.tab();
    expect(entry('Solar')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onPick).toHaveBeenLastCalledWith('solar');

    await user.tab();
    expect(entry('Battery')).toHaveFocus();
    await user.keyboard(' ');
    expect(onPick).toHaveBeenLastCalledWith('bess');

    await user.click(entry('Solar + Battery'));
    expect(onPick).toHaveBeenLastCalledWith('solarBess');
    expect(onPick).toHaveBeenCalledTimes(3);
  });
});

describe('legend text colors (AC-2.4, D-20)', () => {
  const css = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../app/globals.css'),
    'utf8',
  );
  const token = (name: string) => {
    const value = css.match(
      new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6});`),
    )?.[1];
    if (!value) throw new Error(`globals.css has no --color-${name} token.`);
    return value;
  };

  it('meets WCAG AA on white, faded entries included', () => {
    for (const name of ['legend', 'legend-faded']) {
      expect(contrast(token(name), '#ffffff')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('makes faded text lighter than normal text', () => {
    expect(luminance(token('legend-faded'))).toBeGreaterThan(
      luminance(token('legend')),
    );
  });
});

describe('MapLegend Upcoming entry (D-61)', () => {
  const list = () =>
    screen.getByRole('list', { name: 'Filter the map by category' });
  const upcoming = () => {
    const item = within(list()).getAllByRole('listitem').at(-1);
    if (!item?.textContent?.startsWith('Upcoming')) {
      throw new Error('The legend has no Upcoming entry at its end.');
    }
    return item;
  };

  it('ends the list with a purple Upcoming entry when a state is purple', () => {
    render(<MapLegend selection={idle} onPick={vi.fn()} upcoming />);
    const item = upcoming();
    expect(item).toHaveTextContent(/^Upcoming/);
    expect(item.querySelector('[style]')).toHaveStyle({
      backgroundColor: PIPELINE_SHADE,
    });
    expect(item).toHaveTextContent(
      'Purple states have only upcoming projects.',
    );
  });

  it('filters nothing, because upcoming projects have no markers', () => {
    render(<MapLegend selection={idle} onPick={vi.fn()} upcoming />);
    expect(within(upcoming()).queryByRole('button')).toBeNull();
    expect(entries()).toHaveLength(CATEGORIES.length);
  });

  it('previews Upcoming while the pointer is on it, as the other entries do (AC-2.14)', async () => {
    const onHover = vi.fn();
    render(
      <MapLegend
        selection={idle}
        onPick={vi.fn()}
        onHover={onHover}
        upcoming
      />,
    );
    const user = userEvent.setup();
    await user.hover(entry('Solar'));
    await user.hover(upcoming());
    expect(onHover).toHaveBeenLastCalledWith('upcoming');
  });

  it('raises the Upcoming entry and fades the categories while Upcoming shows', () => {
    render(
      <MapLegend
        selection={idle}
        shown={{ filter: 'upcoming', project: null }}
        onPick={vi.fn()}
        upcoming
      />,
    );
    expect(upcoming().firstElementChild).toHaveAttribute('data-look', 'filter');
    expect(entry('Solar')).toHaveAttribute('data-look', 'faded');
  });

  it('fades with the other entries while one category shows', () => {
    const filter: Selection = { ...idle, filter: 'solar' };
    render(<MapLegend selection={filter} onPick={vi.fn()} upcoming />);
    expect(upcoming().firstElementChild).toHaveAttribute('data-look', 'faded');
  });

  it('is missing while no state is purple', () => {
    render(<MapLegend selection={idle} onPick={vi.fn()} />);
    expect(within(list()).getAllByRole('listitem')).toHaveLength(
      CATEGORIES.length,
    );
    expect(screen.queryByText(/Upcoming/)).toBeNull();
  });
});
