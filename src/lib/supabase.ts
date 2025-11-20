import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Função para obter variáveis de ambiente de forma segura
const getEnvVar = (key: string): string => {
  if (typeof window !== 'undefined') {
    // No cliente, usar variáveis públicas
    return (window as any).__ENV__?.[key] || process.env[key] || '';
  }
  return process.env[key] || '';
};

const supabaseUrl = getEnvVar('NEXT_PUBLIC_SUPABASE_URL');
const supabaseAnonKey = getEnvVar('NEXT_PUBLIC_SUPABASE_ANON_KEY');

// Verificar se as variáveis de ambiente estão configuradas corretamente
const isSupabaseConfigured = () => {
  return !!(supabaseUrl && supabaseAnonKey && supabaseUrl.trim() !== '' && supabaseAnonKey.trim() !== '');
};

// Criar cliente apenas se as variáveis estiverem configuradas
let supabaseInstance: SupabaseClient | null = null;

if (isSupabaseConfigured()) {
  try {
    supabaseInstance = createClient(supabaseUrl!, supabaseAnonKey!);
  } catch (error) {
    console.error('Erro ao criar cliente Supabase:', error);
    supabaseInstance = null;
  }
}

export const supabase = supabaseInstance;

// Tipos para o banco de dados
export interface Projeto {
  id: string;
  nome: string;
  servico: string;
  data_inicio: string;
  data_fim: string;
  local: string;
  analytics: {
    totalDuration: string;
    totalDistance: string;
    pointCount: number;
    fileName: string;
    pointCounts: number[];
  };
  criado_em: string;
  criado_por: string;
}

// Funções para gerenciar projetos
export const projetosService = {
  // Listar todos os projetos
  async listarTodos(): Promise<Projeto[]> {
    if (!supabase) {
      console.warn('Supabase não configurado - operando em modo local');
      return [];
    }

    try {
      const { data, error } = await supabase
        .from('projetos')
        .select('*')
        .order('criado_em', { ascending: false });

      if (error) {
        console.error('Erro ao listar projetos:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Erro ao listar projetos:', error);
      return [];
    }
  },

  // Criar novo projeto
  async criar(projeto: Omit<Projeto, 'id' | 'criado_em'>): Promise<Projeto | null> {
    if (!supabase) {
      console.error('Supabase não configurado - não é possível salvar no banco de dados');
      throw new Error('Supabase não configurado. Configure as variáveis de ambiente para salvar no banco de dados.');
    }

    try {
      const { data, error } = await supabase
        .from('projetos')
        .insert([projeto])
        .select()
        .single();

      if (error) {
        console.error('Erro ao criar projeto:', error);
        throw new Error(`Erro ao salvar projeto: ${error.message}`);
      }

      return data;
    } catch (error) {
      console.error('Erro ao criar projeto:', error);
      throw error;
    }
  },

  // Excluir projeto
  async excluir(id: string): Promise<boolean> {
    if (!supabase) {
      console.error('Supabase não configurado - não é possível excluir do banco de dados');
      return false;
    }

    try {
      const { error } = await supabase
        .from('projetos')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('Erro ao excluir projeto:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Erro ao excluir projeto:', error);
      return false;
    }
  },

  // Buscar projeto por ID
  async buscarPorId(id: string): Promise<Projeto | null> {
    if (!supabase) {
      console.warn('Supabase não configurado - operando em modo local');
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('projetos')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        console.error('Erro ao buscar projeto:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Erro ao buscar projeto:', error);
      return null;
    }
  }
};
