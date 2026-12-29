// @vitest-environment jsdom
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCardDef } from '@/engine';
import { LocaleProvider, localeKey } from '@/i18n/Locale';
import { useGameStore } from '@/store/useGameStore';
import { App } from '@/App';
import { GlojoReview } from '@/glojo/GlojoReview';
import { DeckBuilderModal } from '@/components/DeckBuilderModal';
import { DeckCardDetail } from '@/components/DeckCardDetail';

const mockDisposeCardTextureCache = vi.fn();
let capturedCanvasEl: HTMLCanvasElement | null = null;

vi.mock('@/components/arena3d/cardTextureCache', () => ({
  disposeCardTextureCache: (...args: unknown[]) => mockDisposeCardTextureCache(...args),
}));

vi.mock('@react-three/fiber', () => {
  type MockRoot = {
    gl: { domElement: HTMLCanvasElement; outputColorSpace?: string; setClearColor: () => void };
    camera: { lookAt: () => void };
    scene: { background: unknown; fog: unknown };
  };
  const Root = React.createContext<MockRoot | null>(null);
  return {
    Canvas: ({ onCreated, children }: {
      onCreated?: (state: MockRoot) => void;
      children: React.ReactNode;
    }) => {
      const [state] = React.useState<MockRoot>(() => ({
        gl: { domElement: document.createElement('canvas'), setClearColor: () => {} },
        camera: { lookAt: () => {} },
        scene: { background: null, fog: null },
      }));
      React.useEffect(() => {
        capturedCanvasEl = state.gl.domElement;
        onCreated?.(state);
      }, [onCreated, state]);
      // R3F host elements are not HTML. Only mount the context listener in this DOM mock.
      return <Root.Provider value={state}>
        <div data-testid="mock-r3f-canvas">{React.Children.toArray(children)[0]}</div>
      </Root.Provider>;
    },
    useFrame: () => {},
    useThree: (select: (state: MockRoot) => unknown) => select(React.useContext(Root)!),
  };
});

import { Arena3DCanvas } from '@/components/arena3d/Arena3DCanvas';

afterEach(() => {
  localStorage.removeItem(localeKey);
  useGameStore.getState().returnToLobby();
  mockDisposeCardTextureCache.mockClear();
  capturedCanvasEl = null;
  vi.restoreAllMocks();
});

describe('UI/client regressions (U4/U5/U6/U7)', () => {
  it('opens the Bot Match Setup popup from Vs AI, remembers settings, and starts a fresh deal on confirm', async () => {
    let seed = 101;
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((out) => {
      if (out instanceof Uint32Array) out[0] = seed++;
      return out;
    });
    useGameStore.getState().updateSettings({
      playerDeckId: 'red_deck', aiDeckId: 'blue_deck', aiDifficulty: 'normal', muted: true, turnTimerEnabled: false,
    });
    render(<LocaleProvider><App /></LocaleProvider>);

    // 1) Clicking Vs AI opens the Bot Match Setup popup (not immediate start)
    fireEvent.click(screen.getByRole('button', { name: /Vs AI/ }));
    const dialog = await screen.findByTestId('bot-match-setup-modal', {}, { timeout: 10_000 });
    expect(dialog).toBeTruthy();

    // User can adjust difficulty & match options directly inside the popup
    fireEvent.click(within(dialog).getByRole('button', { name: /มาสเตอร์|Master/ }));
    fireEvent.click(within(dialog).getByTestId('bot-setup-confirm-start'));

    const first = useGameStore.getState().gameState!;
    expect(first.aiDifficulty).toBe('master');

    // 2) Returning to lobby and launching again remembers chosen decks & difficulty, dealing a fresh hand
    act(() => useGameStore.getState().returnToLobby());
    fireEvent.click(screen.getByRole('button', { name: /Vs AI/ }));
    fireEvent.click(await screen.findByTestId('bot-setup-confirm-start', {}, { timeout: 10_000 }));
    const second = useGameStore.getState().gameState!;
    expect(second.matchId).not.toBe(first.matchId);
    expect(second.aiDifficulty).toBe('master');
    for (const seat of ['player', 'ai'] as const) {
      expect(second.players[seat].deckId).toBe(first.players[seat].deckId);
      expect(second.players[seat].hand.map((card) => card.cardId))
        .not.toEqual(first.players[seat].hand.map((card) => card.cardId));
    }
  });

  it('U4: App tracks pointermove and cancels RESOURCE_TARGET on Escape and right-click', () => {
    localStorage.setItem(localeKey, 'en');
    render(
      <LocaleProvider>
        <App />
      </LocaleProvider>,
    );

    act(() => {
      useGameStore.setState({
        interaction: {
          mode: 'RESOURCE_TARGET',
          color: 'RED',
          validTargets: [{ kind: 'HERO', playerId: 'ai' }],
          origin: { x: 10, y: 20 },
        },
      });
    });

    // Pointer movement updates pointerPos while in RESOURCE_TARGET
    const moveEvent = new MouseEvent('pointermove', { clientX: 321, clientY: 123, bubbles: true });
    act(() => {
      window.dispatchEvent(moveEvent);
    });
    expect(useGameStore.getState().pointerPos).toEqual({ x: 321, y: 123 });

    // Escape cancels RESOURCE_TARGET
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');

    // Re-enter RESOURCE_TARGET and verify right-click (contextmenu) cancels and prevents default
    act(() => {
      useGameStore.setState({
        interaction: {
          mode: 'RESOURCE_TARGET',
          color: 'RED',
          validTargets: [{ kind: 'HERO', playerId: 'ai' }],
          origin: { x: 10, y: 20 },
        },
      });
    });
    const ctxEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(ctxEvent);
    });
    expect(ctxEvent.defaultPrevented).toBe(true);
    expect(useGameStore.getState().interaction.mode).toBe('IDLE');
  });

  it('U5: Arena3DCanvas disposes card texture cache on webglcontextlost and unmount', () => {
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      type: string,
    ) {
      if (type === 'webgl2' || type === 'webgl') {
        return { getExtension: () => null } as unknown as RenderingContext;
      }
      return origGetContext.call(this, type as '2d');
    });

    const { unmount } = render(
      <Arena3DCanvas
        timeOfDay="DAY"
        playerBiome="STONE"
        aiBiome="STONE"
        fxQuality="high"
        turnsUntilShift={5}
        cycleProgress={0.5}
      />,
    );

    expect(capturedCanvasEl).not.toBeNull();
    // Loading indicator badge is visible immediately while WebGL boots before first frame
    expect(screen.getByTestId('arena-3d-loading-indicator').textContent).toContain('กำลังโหลดสนาม');
    mockDisposeCardTextureCache.mockClear();

    const retiredCanvas = capturedCanvasEl!;
    act(() => {
      retiredCanvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    });
    expect(mockDisposeCardTextureCache).toHaveBeenCalled();

    mockDisposeCardTextureCache.mockClear();
    const retiredEvent = new Event('webglcontextlost', { cancelable: true });
    retiredCanvas.dispatchEvent(retiredEvent);
    expect(retiredEvent.defaultPrevented).toBe(false);
    expect(mockDisposeCardTextureCache).not.toHaveBeenCalled();
    unmount();
    expect(mockDisposeCardTextureCache).toHaveBeenCalledTimes(1);
  });

  it('U6: GlojoReview banner accurately reflects playable pool integration in EN and TH', () => {
    localStorage.setItem(localeKey, 'en');
    const { unmount } = render(
      <LocaleProvider>
        <GlojoReview onExit={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.queryByText(/not available in decks or matches/i)).toBeNull();
    expect(screen.getByText(/integrated into the playable card pool/i)).toBeTruthy();
    unmount();

    localStorage.setItem(localeKey, 'th');
    render(
      <LocaleProvider>
        <GlojoReview onExit={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.queryByText(/ยังไม่เปิดให้เล่นหรือใส่เด็ค/)).toBeNull();
    expect(screen.getByText(/รวมเข้าสู่คลังการ์ดที่เล่นได้แล้ว/)).toBeTruthy();
  });

  it('U7: DeckBuilderModal translates type and color filter labels in EN mode', () => {
    localStorage.setItem(localeKey, 'en');
    render(
      <LocaleProvider>
        <DeckBuilderModal open onClose={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.getByRole('button', { name: 'All Types' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Colorless' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'All' }).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('button', { name: 'ทุกชนิด' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'ไร้สี' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'ทั้งหมด' })).toBeNull();
  });

  it('U7: DeckCardDetail does not duplicate activated ability description in EN mode', () => {
    localStorage.setItem(localeKey, 'en');
    const card = getCardDef('halo_valkyrie');
    render(
      <LocaleProvider>
        <DeckCardDetail card={card} onClose={() => {}} />
      </LocaleProvider>,
    );
    const rulesRegion = screen.getByRole('region', { name: 'Card effects' });
    const paragraphs = rulesRegion.querySelectorAll('p');
    expect(paragraphs.length).toBe(1);
    expect(within(rulesRegion).getByText(/Restore 1 HP to your hero/)).toBeTruthy();
  });
});

it('lets the player opt into local bot learning and clear it by switching off',async()=>{
  const {localBotReplay}=await import('../../storage/localBotReplay');
  localBotReplay.setEnabled(false);
  localStorage.setItem(localeKey,'en');
  render(<LocaleProvider><App /></LocaleProvider>);
  fireEvent.click(screen.getByRole('button',{name:/^Settings$/i}));
  const check=screen.getByRole('checkbox',{name:/Let the bot learn from my matches/i}) as HTMLInputElement;
  expect(check.checked).toBe(false);
  fireEvent.click(check);
  expect(check.checked).toBe(true);
  expect(localBotReplay.enabled()).toBe(true);
  fireEvent.click(check);
  expect(check.checked).toBe(false);
  expect(localBotReplay.enabled()).toBe(false);
});
