/**
 * Simple Domain — Vista de Memoria Episódica (/memory y /admin/memory)
 * Gestiona reglas permanentes de memoria episódica del agente.
 */

import React, { useEffect, useState } from 'react';
import { Database, Plus, RefreshCw, Search } from 'lucide-react';
import {
  deleteEpisodicMemory,
  getEpisodicMemories,
  recordEpisodicMemory,
} from '../../services/relicMemoryService';
import { EpisodicMemoryRule } from '../../types/relic';
import { EpisodicRuleItem } from '../components/memory/EpisodicRuleItem';
import { EpisodicRuleForm } from '../components/memory/EpisodicRuleForm';

export const MemoryView: React.FC = () => {
  const [memories, setMemories] = useState<EpisodicMemoryRule[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fetchMemories = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getEpisodicMemories();
      setMemories(data);
    } catch {
      setError('No se pudo conectar con el servicio de memoria episódica.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMemories();
  }, []);

  const handleAddRule = async (topic: string, conclusion: string) => {
    setIsLoading(true);
    const created = await recordEpisodicMemory(topic, conclusion);
    if (created) {
      setIsAdding(false);
      await fetchMemories();
    } else {
      setError('No se pudo guardar la regla de memoria.');
    }
    setIsLoading(false);
  };

  const handleDeleteRule = async (id: string) => {
    if (!window.confirm('¿Eliminar esta regla de la memoria episódica permanente?')) return;
    setIsLoading(true);
    await deleteEpisodicMemory(id);
    await fetchMemories();
    setIsLoading(false);
  };

  const filtered = memories.filter(
    (m) =>
      m.topic.toLowerCase().includes(search.toLowerCase()) ||
      m.conclusion.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#07080D] text-gray-100 px-6 py-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#232736] pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-tech uppercase tracking-widest text-cyber-red mb-1">
              <Database className="w-3.5 h-3.5" />
              <span>RELIC-OS // Memoria Episódica</span>
            </div>
            <h1 className="text-2xl font-semibold text-white">Memoria Permanente</h1>
            <p className="text-sm text-gray-400 mt-1">
              Reglas, preferencias y contexto persistente que el motor recuerda entre sesiones.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchMemories}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B0D14] hover:bg-[#141824] border border-[#232736] text-xs text-gray-300 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAdding((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyber-red hover:bg-red-600 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Regla</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-xl bg-red-950/60 border border-red-500/40 text-xs text-red-200">
            {error}
          </div>
        )}

        {isAdding && (
          <EpisodicRuleForm
            onSubmit={handleAddRule}
            isLoading={isLoading}
          />
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en memoria episódica..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#0B0D14] border border-[#232736] text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-cyber-red/60"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#232736] bg-[#0B0D14] p-8 text-center text-sm text-gray-400">
            {isLoading ? 'Cargando memoria episódica...' : 'No hay reglas de memoria registradas.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((rule) => (
              <EpisodicRuleItem
                key={rule.id}
                rule={rule}
                onDelete={() => handleDeleteRule(rule.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
