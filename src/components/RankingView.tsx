import { useEffect, useState } from 'react';
import { Crown, Medal, Trophy } from 'lucide-react';
import { fetchLeaderboard } from '../services/platformService';
import type { LeaderboardEntry } from '../types/platform';

export function RankingView() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLeaderboard()
      .then(setEntries)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-[#141A29] to-[#0F131C] border border-amber-500/25 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-amber-400">Classificação Demonstrativa</div>
          <h1 className="text-2xl font-bold text-white">Ranking de Jogadores</h1>
          <p className="text-xs text-slate-400">
            Top jogadores por pontuação em créditos virtuais e maior multiplicador alcançado.
          </p>
        </div>
        <Trophy className="w-10 h-10 text-amber-400 shrink-0" />
      </div>

      <div className="rounded-2xl bg-[#0F131C] border border-white/10 p-5">
        {loading ? (
          <div className="py-10 text-center text-sm text-slate-400">Carregando ranking...</div>
        ) : entries.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            Nenhum jogador ranqueado ainda. Entre e jogue uma partida demo para inaugurar o ranking!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3 pr-4">Posição</th>
                  <th className="py-3 pr-4">Jogador</th>
                  <th className="py-3 pr-4">Nível</th>
                  <th className="py-3 pr-4 text-right">Partidas</th>
                  <th className="py-3 pr-4 text-right">Maior Mult.</th>
                  <th className="py-3 text-right">Pontuação Demo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((entry, idx) => (
                  <tr key={entry.uid} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 pr-4 font-mono font-bold text-amber-400 tabular-nums">
                      {idx === 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <Crown className="w-4 h-4" /> #1
                        </span>
                      ) : idx < 3 ? (
                        <span className="inline-flex items-center gap-1 text-blue-400">
                          <Medal className="w-4 h-4" /> #{idx + 1}
                        </span>
                      ) : (
                        `#${idx + 1}`
                      )}
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-white">{entry.displayName}</td>
                    <td className="py-3.5 pr-4 text-xs text-blue-300">{entry.tier}</td>
                    <td className="py-3.5 pr-4 text-right font-mono text-slate-300 tabular-nums">
                      {entry.gamesPlayed}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono text-emerald-400 tabular-nums">
                      {entry.biggestMultiplier.toFixed(2)}x
                    </td>
                    <td className="py-3.5 text-right font-mono font-bold text-amber-400 tabular-nums">
                      {entry.virtualScore.toLocaleString('pt-BR')} CR
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
