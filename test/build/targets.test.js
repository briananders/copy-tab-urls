import { describe, expect, it } from 'vitest';
import {
  BUILD_TARGETS,
  STORE_PACKAGE_TARGETS,
  parseTargetArguments,
  resolveTargets,
} from '../../scripts/lib/targets.js';

describe('BUILD_TARGETS', () => {
  it('builds for Chrome, Edge, Firefox, and Safari', () => {
    expect(BUILD_TARGETS).toEqual(['chrome', 'edge', 'firefox', 'safari']);
    expect(Object.isFrozen(BUILD_TARGETS)).toBe(true);
  });

  it('packages a store zip for every target except Safari, which ships through Xcode', () => {
    expect(STORE_PACKAGE_TARGETS).toEqual(['chrome', 'edge', 'firefox']);
    expect(Object.isFrozen(STORE_PACKAGE_TARGETS)).toBe(true);
  });
});

describe('resolveTargets', () => {
  it('expands "all" to every target', () => {
    expect(resolveTargets('all')).toEqual(['chrome', 'edge', 'firefox', 'safari']);
  });

  it('accepts a single target', () => {
    expect(resolveTargets('firefox')).toEqual(['firefox']);
  });

  it('accepts a comma-separated list, ignoring spaces and repeats', () => {
    expect(resolveTargets('safari, chrome,safari')).toEqual(['safari', 'chrome']);
  });

  it('rejects an unknown target and lists the valid ones', () => {
    expect(() => resolveTargets('opera')).toThrow(
      'Unknown build target "opera". Use one of: all, chrome, edge, firefox, safari',
    );
  });

  it('rejects an empty value', () => {
    expect(() => resolveTargets('')).toThrow(/Unknown build target ""/);
  });
});

describe('parseTargetArguments', () => {
  it('defaults to every target', () => {
    expect(parseTargetArguments([])).toEqual(['chrome', 'edge', 'firefox', 'safari']);
  });

  it('reads "--target <value>"', () => {
    expect(parseTargetArguments(['--target', 'chrome'])).toEqual(['chrome']);
  });

  it('reads "--target=<value>"', () => {
    expect(parseTargetArguments(['--target=edge,firefox'])).toEqual(['edge', 'firefox']);
  });

  it('rejects "--target" without a value', () => {
    expect(() => parseTargetArguments(['--target'])).toThrow('Missing value for --target');
  });

  it('rejects unknown arguments', () => {
    expect(() => parseTargetArguments(['--minify'])).toThrow('Unknown argument: --minify');
  });
});
