/* cspell:disable */
import { useState, useEffect } from 'react';

export interface TimerPartOption {
  meetingType: 'Meio de Semana' | 'Fim de Semana';
  weekLabel: string;
  partTitle: string;
  assignee: string;
  targetMinutes: number;
}

export interface SavedPartTiming {
  id: string;
  meetingType: 'Meio de Semana' | 'Fim de Semana';
  weekLabel: string;
  partTitle: string;
  assignee: string;
  targetMinutes: number;
  elapsedSeconds: number;
  savedAt: string;
}

interface MeetingPartTimerProps {
  apiUrl: string;
  theme: 'dark' | 'light';
  weekLabel: string;
  defaultMeetingType: 'Meio de Semana' | 'Fim de Semana';
  options: TimerPartOption[];
  externalSelectedPart?: TimerPartOption | null;
  canControl: boolean;
  onSavedToPostgres?: () => void;
  onTimingsChange?: (timings: SavedPartTiming[]) => void;
}

const STORAGE_KEY = '@horto:meeting_part_timings';

function formatClock(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mins}:${secs}` : `${mins}:${secs}`;
}

export default function MeetingPartTimer({
  apiUrl,
  theme,
  weekLabel,
  defaultMeetingType,
  options,
  externalSelectedPart,
  canControl,
  onSavedToPostgres,
  onTimingsChange,
}: MeetingPartTimerProps) {
  const [meetingType, setMeetingType] = useState<'Meio de Semana' | 'Fim de Semana'>(
    defaultMeetingType
  );
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [customTargetMinutes, setCustomTargetMinutes] = useState<number | null>(null);

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [alsoSaveHistory, setAlsoSaveHistory] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState<boolean>(false);

  const [savedTimings, setSavedTimings] = useState<SavedPartTiming[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });

  const [lastExternalKey, setLastExternalKey] = useState<string>('');
  const currentExternalKey = externalSelectedPart
    ? `${externalSelectedPart.meetingType}::${externalSelectedPart.weekLabel}::${externalSelectedPart.partTitle}`
    : '';

  if (externalSelectedPart && currentExternalKey !== lastExternalKey) {
    setLastExternalKey(currentExternalKey);
    setMeetingType(externalSelectedPart.meetingType);
    const foundIdx = options
      .filter((o) => o.meetingType === externalSelectedPart.meetingType)
      .findIndex((o) => o.partTitle === externalSelectedPart.partTitle);
    setSelectedIndex(foundIdx >= 0 ? foundIdx : 0);
    setCustomTargetMinutes(externalSelectedPart.targetMinutes || 10);
    setIsRunning(false);
    setElapsedSeconds(0);
  }

  const filteredOptions = options.filter((o) => o.meetingType === meetingType);
  const activeOption =
    externalSelectedPart && currentExternalKey === lastExternalKey
      ? externalSelectedPart
      : filteredOptions[selectedIndex] || filteredOptions[0] || null;
  const targetMinutes = customTargetMinutes ?? activeOption?.targetMinutes ?? 10;

  useEffect(() => {
    if (!isRunning) return;
    const startTs = Math.floor(Date.now() / 1000) - elapsedSeconds;
    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor(Date.now() / 1000) - startTs);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning, elapsedSeconds]);

  const handleSelectPart = (idx: number) => {
    setIsRunning(false);
    setElapsedSeconds(0);
    setSelectedIndex(idx);
    setCustomTargetMinutes(null);
  };

  const handleSaveTiming = async () => {
    if (elapsedSeconds === 0) return;
    setIsRunning(false);

    const finalTitle = activeOption?.partTitle || `Parte (${meetingType})`;
    const finalAssignee = activeOption?.assignee || 'Não informado';
    const nowStr = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const newRecord: SavedPartTiming = {
      id: crypto.randomUUID(),
      meetingType,
      weekLabel: weekLabel || activeOption?.weekLabel || 'Semana Atual',
      partTitle: finalTitle,
      assignee: finalAssignee,
      targetMinutes: Math.max(1, Number(targetMinutes) || 1),
      elapsedSeconds,
      savedAt: nowStr,
    };

    const updated = [newRecord, ...savedTimings];
    setSavedTimings(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    if (onTimingsChange) onTimingsChange(updated);

    if (alsoSaveHistory && finalAssignee !== 'Não informado') {
      setSaving(true);
      try {
        await fetch(`${apiUrl}/parts-history`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personName: finalAssignee,
            dateStr: nowStr,
            partTitle: `${finalTitle} • Tempo: ${formatClock(elapsedSeconds)}`,
            roleType: 'Publicador',
          }),
        });
        if (onSavedToPostgres) onSavedToPostgres();
      } catch {
        // Offline: já está guardado localmente
      } finally {
        setSaving(false);
      }
    }

    setElapsedSeconds(0);
    setShowSavedDrawer(true);
  };

  const handleDeleteTiming = (id: string) => {
    const updated = savedTimings.filter((item) => item.id !== id);
    setSavedTimings(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    if (onTimingsChange) onTimingsChange(updated);
  };

  const targetSec = Math.max(1, targetMinutes) * 60;
  const isOvertime = elapsedSeconds > targetSec;
  const isDark = theme === 'dark';

  const boxClass = isDark
    ? 'bg-[#1D1F1D] border-[#343834] text-[#EAECE9]'
    : 'bg-white border-[#DEE2E6] text-[#212529]';

  const inputClass = isDark
    ? 'bg-[#121412] border-[#3A3E3A] text-white'
    : 'bg-white border-[#CED4DA] text-[#212529]';

  return (
    <div className={`rounded-2xl border p-3.5 space-y-2.5 text-xs shadow-md ${boxClass}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-base">⏱️</span>
          <div className="min-w-0">
            <strong className="text-xs block truncate text-[#C89B3C]">
              {activeOption ? activeOption.partTitle : 'Selecione uma parte abaixo'}
            </strong>
            <span className="text-[11px] opacity-80 block truncate">
              {activeOption?.assignee ? `${activeOption.assignee} • ` : ''}
              Meta: {targetMinutes} min
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowSavedDrawer((prev) => !prev)}
          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer shrink-0 ${
            isDark
              ? 'bg-[#282B28] text-[#EAECE9] border-[#444944]'
              : 'bg-[#F8F8F7] text-[#373433] border-[#CED4DA]'
          }`}
        >
          📋 Salvos ({savedTimings.length})
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        <select
          value={selectedIndex}
          onChange={(e) => handleSelectPart(Number(e.target.value))}
          className={`col-span-3 p-1.5 rounded-lg border text-[11px] font-semibold ${inputClass}`}
        >
          {filteredOptions.map((opt, idx) => (
            <option key={`${opt.partTitle}-${idx}`} value={idx}>
              {opt.partTitle} {opt.assignee ? `(${opt.assignee})` : ''}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1">
          <input
            type="number"
            min={1}
            max={120}
            value={targetMinutes}
            onChange={(e) => setCustomTargetMinutes(Math.max(1, Number(e.target.value) || 1))}
            className={`w-full p-1.5 rounded-lg border text-[11px] font-bold text-center ${inputClass}`}
            title="Minutos previstos"
          />
          <span className="text-[10px] opacity-70">min</span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <div>
          <span
            className={`text-2xl font-mono font-extrabold tracking-tight ${
              isOvertime
                ? 'text-red-500'
                : isRunning
                ? 'text-emerald-400'
                : ''
            }`}
          >
            {formatClock(elapsedSeconds)}
          </span>
          {isOvertime && (
            <span className="text-[10px] text-red-400 font-bold block">
              +{formatClock(elapsedSeconds - targetSec)} passou
            </span>
          )}
        </div>

        {canControl ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsRunning((prev) => !prev)}
              className={`px-3.5 py-2 rounded-xl font-bold uppercase text-[11px] cursor-pointer text-white ${
                isRunning
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-[#466044] hover:bg-[#537150]'
              }`}
            >
              {isRunning ? '⏸ Pausar' : '▶ Iniciar'}
            </button>

            <button
              type="button"
              onClick={handleSaveTiming}
              disabled={elapsedSeconds === 0 || saving}
              className="px-3.5 py-2 rounded-xl font-bold uppercase text-[11px] bg-[#C89B3C] hover:bg-[#d8ab4c] text-[#121A13] disabled:opacity-40 cursor-pointer"
            >
              {saving ? '...' : '⏹ Salvar'}
            </button>

            {elapsedSeconds > 0 && (
              <button
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setElapsedSeconds(0);
                }}
                className="px-2.5 py-2 rounded-xl font-bold text-[11px] border border-red-400/50 text-red-400 cursor-pointer"
                title="Zerar cronômetro"
              >
                ↺
              </button>
            )}
          </div>
        ) : (
          <span className="text-[11px] opacity-70">🔒 Somente leitura</span>
        )}
      </div>

      {canControl && (
        <label className="flex items-center gap-2 cursor-pointer text-[10px] opacity-80">
          <input
            type="checkbox"
            checked={alsoSaveHistory}
            onChange={(e) => setAlsoSaveHistory(e.target.checked)}
            className="accent-[#C89B3C] w-3.5 h-3.5"
          />
          <span>Gravar tempo também no Histórico de Partes (PostgreSQL)</span>
        </label>
      )}

      {showSavedDrawer && savedTimings.length > 0 && (
        <div className="pt-2 border-t border-current/15 space-y-1.5 max-h-44 overflow-y-auto">
          {savedTimings.map((item) => {
            const passou = item.elapsedSeconds > item.targetMinutes * 60;
            return (
              <div
                key={item.id}
                className="p-2 rounded-xl bg-black/25 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <strong className="block truncate">{item.partTitle}</strong>
                  <span className="text-[10px] opacity-75 block truncate">
                    {item.assignee} • {item.meetingType} ({item.savedAt})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono font-extrabold ${
                      passou ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {formatClock(item.elapsedSeconds)} / {item.targetMinutes}m
                  </span>
                  {canControl && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTiming(item.id)}
                      className="text-red-400 hover:text-red-300 text-xs cursor-pointer"
                      title="Apagar registro"
                    >
                      🗑️
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}