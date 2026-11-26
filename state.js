
// Single owner of the mutable state shared across modules. Read and write through `store`.
export const store = {
  perfil: {},
  current: null,
  view: { kind: 'home' },
  assinados: [],
  docState: new Map(),
  docHashes: new Map(),
  lockMin: 10,
  pending: null,
  saveStatus: '',
  saveState: '',
};

export const photoUrls = new Map();
