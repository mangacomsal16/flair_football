/** Nacionalidades e bandeiras em miniatura (15 x 10 pixels). */
export interface Nation {
  id: string;
  name: string;
  /** Faixas: direção e lista de [cor, peso]. */
  bands: ['h' | 'v', ...[string, number][]];
  mark?: { kind: 'disco' | 'losango' | 'triangulo' | 'cruz' | 'canto' | 'sol' | 'estrela'; hex: string; hex2?: string };
}

export const NATIONS: Nation[] = [
  { id: 'BR', name: 'Brasil', bands: ['h', ['#1f9d4d', 1]], mark: { kind: 'losango', hex: '#ffcf24', hex2: '#2456d6' } },
  { id: 'AR', name: 'Argentina', bands: ['h', ['#7cc0ea', 3], ['#f6f6f2', 4], ['#7cc0ea', 3]], mark: { kind: 'sol', hex: '#f0b52a' } },
  { id: 'UY', name: 'Uruguai', bands: ['h', ['#f6f6f2', 2], ['#3a7fd0', 2], ['#f6f6f2', 2], ['#3a7fd0', 2], ['#f6f6f2', 2]], mark: { kind: 'canto', hex: '#f6f6f2', hex2: '#f0b52a' } },
  { id: 'PY', name: 'Paraguai', bands: ['h', ['#d5302f', 3], ['#f6f6f2', 4], ['#2456d6', 3]] },
  { id: 'CO', name: 'Colômbia', bands: ['h', ['#ffcf24', 5], ['#2456d6', 2.5], ['#d5302f', 2.5]] },
  { id: 'CL', name: 'Chile', bands: ['h', ['#f6f6f2', 5], ['#d5302f', 5]], mark: { kind: 'canto', hex: '#2456d6', hex2: '#f6f6f2' } },
  { id: 'PE', name: 'Peru', bands: ['v', ['#d5302f', 1], ['#f6f6f2', 1], ['#d5302f', 1]] },
  { id: 'EC', name: 'Equador', bands: ['h', ['#ffcf24', 5], ['#2456d6', 2.5], ['#d5302f', 2.5]], mark: { kind: 'sol', hex: '#7a4a22' } },
  { id: 'BO', name: 'Bolívia', bands: ['h', ['#d5302f', 3], ['#ffcf24', 4], ['#1f9d4d', 3]] },
  { id: 'VE', name: 'Venezuela', bands: ['h', ['#ffcf24', 3], ['#2456d6', 4], ['#d5302f', 3]], mark: { kind: 'sol', hex: '#f6f6f2' } },
  { id: 'PT', name: 'Portugal', bands: ['v', ['#1f7a43', 2], ['#d5302f', 3]], mark: { kind: 'sol', hex: '#ffcf24' } },
  { id: 'AO', name: 'Angola', bands: ['h', ['#d5302f', 1], ['#1b1c20', 1]], mark: { kind: 'sol', hex: '#ffcf24' } },
  { id: 'MZ', name: 'Moçambique', bands: ['h', ['#1f7a43', 3], ['#1b1c20', 4], ['#ffcf24', 3]], mark: { kind: 'triangulo', hex: '#d5302f' } },
  { id: 'CV', name: 'Cabo Verde', bands: ['h', ['#2456d6', 5], ['#f6f6f2', 1], ['#d5302f', 1], ['#f6f6f2', 1], ['#2456d6', 2]] },
  { id: 'NG', name: 'Nigéria', bands: ['v', ['#1f9d4d', 1], ['#f6f6f2', 1], ['#1f9d4d', 1]] },
  { id: 'JP', name: 'Japão', bands: ['h', ['#f6f6f2', 1]], mark: { kind: 'disco', hex: '#d5302f' } },
  { id: 'IT', name: 'Itália', bands: ['v', ['#1f9d4d', 1], ['#f6f6f2', 1], ['#d5302f', 1]] },
  { id: 'ES', name: 'Espanha', bands: ['h', ['#d5302f', 2.5], ['#ffcf24', 5], ['#d5302f', 2.5]] },
  { id: 'FR', name: 'França', bands: ['v', ['#2456d6', 1], ['#f6f6f2', 1], ['#d5302f', 1]] },
  { id: 'DE', name: 'Alemanha', bands: ['h', ['#1b1c20', 1], ['#d5302f', 1], ['#ffcf24', 1]] },
];

export const getNation = (id: string): Nation => NATIONS.find((n) => n.id === id) ?? NATIONS[0];
