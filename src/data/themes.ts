export interface PlatformThemeDefinition {
  id: string;
  name: string;
  chineseLabel: string;
  description: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  header: string;
  accent: string;
  accentFg: string;
  secondary: string;
  border: string;
}

export const PLATFORM_THEMES: PlatformThemeDefinition[] = [
  {
    id: 'aurum-obsidian',
    name: 'Ouro Obsidiana Imperial',
    chineseLabel: '黑金尊贵',
    description: 'Padrão clássico preto obsidiana com ouro 24K de alto contraste.',
    bg: '#090B10',
    surface: '#0F131C',
    surfaceAlt: '#151B27',
    header: '#0B0E16',
    accent: '#F59E0B',
    accentFg: '#090B10',
    secondary: '#D4AF37',
    border: '#1E293B',
  },
  {
    id: 'crimson-dragon',
    name: 'Dragão Vermelho Chinês',
    chineseLabel: '中国红龙',
    description: 'Vermelho imperial estilo plataforma chinesa original com detalhes dourados.',
    bg: '#160609',
    surface: '#220A0F',
    surfaceAlt: '#2D0F16',
    header: '#1A070B',
    accent: '#FBBF24',
    accentFg: '#160609',
    secondary: '#EF4444',
    border: '#4C141F',
  },
  {
    id: 'jade-emperor',
    name: 'Imperador de Jade',
    chineseLabel: '翡翠皇朝',
    description: 'Verde esmeralda escuro com brilho dourado e acabamento nobre.',
    bg: '#06120E',
    surface: '#0B1D17',
    surfaceAlt: '#112A22',
    header: '#081611',
    accent: '#10B981',
    accentFg: '#04110C',
    secondary: '#F59E0B',
    border: '#193C31',
  },
  {
    id: 'sapphire-palace',
    name: 'Palácio Safira Macau',
    chineseLabel: '蓝宝石殿',
    description: 'Azul marinho profundo com destaques ciano e ouro branco.',
    bg: '#060D1A',
    surface: '#0B162B',
    surfaceAlt: '#11203D',
    header: '#081020',
    accent: '#38BDF8',
    accentFg: '#05101F',
    secondary: '#FBBF24',
    border: '#1D3358',
  },
  {
    id: 'neon-macau',
    name: 'Macau Neon Noturno',
    chineseLabel: '澳门霓虹',
    description: 'Estilo noturno de Macau com magenta elétrico e dourado.',
    bg: '#100716',
    surface: '#1A0C24',
    surfaceAlt: '#251234',
    header: '#14091C',
    accent: '#EC4899',
    accentFg: '#FFFFFF',
    secondary: '#F59E0B',
    border: '#3D1D52',
  },
  {
    id: 'fortunetiger-red',
    name: 'Tigre da Fortuna (PG Style)',
    chineseLabel: '招财老虎',
    description: 'Inspirado nos grandes sucessos PG Soft: bordô quente e ouro vivo.',
    bg: '#1A0805',
    surface: '#290E08',
    surfaceAlt: '#38150D',
    header: '#200A06',
    accent: '#FB923C',
    accentFg: '#1A0805',
    secondary: '#FACC15',
    border: '#572214',
  },
  {
    id: 'cyber-shanghai',
    name: 'Xangai Cyber Tech',
    chineseLabel: '赛博上海',
    description: 'Visual tecnológico moderno com grafite escuro e turquesa vivo.',
    bg: '#050C12',
    surface: '#0A1620',
    surfaceAlt: '#102231',
    header: '#071018',
    accent: '#14B8A6',
    accentFg: '#041214',
    secondary: '#38BDF8',
    border: '#1A364B',
  },
  {
    id: 'royal-bronze',
    name: 'Bronze Imperial Clássico',
    chineseLabel: '古铜王朝',
    description: 'Marrom ébano sofisticado com bronze acetinado e âmbar.',
    bg: '#120D08',
    surface: '#1C140D',
    surfaceAlt: '#271D13',
    header: '#16100A',
    accent: '#D97706',
    accentFg: '#FFFFFF',
    secondary: '#FBBF24',
    border: '#42301F',
  },
  {
    id: 'emerald-fortune',
    name: 'Fortuna Verde Dinastia',
    chineseLabel: '盛世绿金',
    description: 'Verde selva profundo focado em alta legibilidade e destaque em ouro.',
    bg: '#071409',
    surface: '#0E2212',
    surfaceAlt: '#15311B',
    header: '#0A1A0D',
    accent: '#22C55E',
    accentFg: '#051408',
    secondary: '#F59E0B',
    border: '#214729',
  },
  {
    id: 'ruby-phoenix',
    name: 'Fênix Rubi Suprema',
    chineseLabel: '凤凰红钻',
    description: 'Rubi vibrante para campanhas agressivas de conversão e bônus.',
    bg: '#15060D',
    surface: '#220B16',
    surfaceAlt: '#301020',
    header: '#190811',
    accent: '#F43F5E',
    accentFg: '#FFFFFF',
    secondary: '#FBBF24',
    border: '#4E1A32',
  },
  {
    id: 'midnight-violet',
    name: 'Violeta Meia-Noite VIP',
    chineseLabel: '紫金贵宾',
    description: 'Roxo profundo de clube fechado com realces lavanda e dourado.',
    bg: '#0B0816',
    surface: '#130E26',
    surfaceAlt: '#1C1538',
    header: '#0E0A1D',
    accent: '#A855F7',
    accentFg: '#FFFFFF',
    secondary: '#F59E0B',
    border: '#31255C',
  },
  {
    id: 'carbon-gold',
    name: 'Carbono Cinza Executivo',
    chineseLabel: '极简黑金',
    description: 'Cinza carbono fosco ultra limpo com botões ouro champanhe.',
    bg: '#101214',
    surface: '#181B1F',
    surfaceAlt: '#22262C',
    header: '#13161A',
    accent: '#EAB308',
    accentFg: '#101214',
    secondary: '#94A3B8',
    border: '#2F353E',
  },
];

export function getThemeDefinition(themeId?: string): PlatformThemeDefinition {
  return (
    PLATFORM_THEMES.find((t) => t.id === themeId) ||
    PLATFORM_THEMES[0]
  );
}

export function applyPlatformTheme(themeId?: string): PlatformThemeDefinition {
  const def = getThemeDefinition(themeId);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.aurumTheme = def.id;
    root.style.setProperty('--theme-bg', def.bg);
    root.style.setProperty('--theme-surface', def.surface);
    root.style.setProperty('--theme-surface-alt', def.surfaceAlt);
    root.style.setProperty('--theme-header', def.header);
    root.style.setProperty('--theme-accent', def.accent);
    root.style.setProperty('--theme-accent-fg', def.accentFg);
    root.style.setProperty('--theme-secondary', def.secondary);
    root.style.setProperty('--theme-border', def.border);
  }
  return def;
}
