const activeTheme = 'green-screen';

const themeColors = {
  original: '#151b17',
  'deep-sea': '#0b1726',
  'green-screen': '#0b170e',
  'desert-run': '#201811',
};

export function resolveTheme(name = activeTheme) {
  if (!Object.hasOwn(themeColors, name)) {
    throw new Error(`Unknown Ghost Relay theme "${name}". Use one of: ${Object.keys(themeColors).join(', ')}.`);
  }
  return { name, color: themeColors[name] };
}
