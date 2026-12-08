import { createContext, useContext, useMemo, useReducer, type Dispatch, type ReactNode } from 'react';
import type {
  AppData,
  Channel,
  EscalationId,
  Incident,
  IncidentStatus,
  IncidentUpdate,
  Member,
  Monitor,
  Role,
  Severity,
} from '../types';
import { createSeedData } from '../data/seed';

export type AppAction =
  | { type: 'monitor/togglePause'; id: string }
  | { type: 'monitor/add'; monitor: Monitor }
  | { type: 'incident/postUpdate'; incidentId: string; status: IncidentStatus; update: IncidentUpdate }
  | { type: 'member/setRole'; memberId: string; role: Role }
  | { type: 'routing/set'; channel: Channel; severity: Severity; value: boolean }
  | { type: 'settings/setFlag'; key: 'autoIncidents' | 'quietHours'; value: boolean }
  | { type: 'settings/setEscalation'; value: EscalationId };

function reducer(state: AppData, action: AppAction): AppData {
  switch (action.type) {
    case 'monitor/togglePause':
      return {
        ...state,
        monitors: state.monitors.map((m) => (m.id === action.id ? { ...m, paused: !m.paused } : m)),
      };
    case 'monitor/add':
      return { ...state, monitors: [action.monitor, ...state.monitors] };
    case 'incident/postUpdate':
      return {
        ...state,
        incidents: state.incidents.map((incident: Incident) =>
          incident.id === action.incidentId
            ? { ...incident, status: action.status, updates: [action.update, ...incident.updates] }
            : incident,
        ),
      };
    case 'member/setRole':
      return {
        ...state,
        members: state.members.map((m: Member) => (m.id === action.memberId ? { ...m, role: action.role } : m)),
      };
    case 'routing/set':
      return {
        ...state,
        routing: {
          ...state.routing,
          [action.channel]: { ...state.routing[action.channel], [action.severity]: action.value },
        },
      };
    case 'settings/setFlag':
      return { ...state, [action.key]: action.value };
    case 'settings/setEscalation':
      return { ...state, escalation: action.value };
    default:
      return state;
  }
}

interface StoreContextValue {
  data: AppData;
  dispatch: Dispatch<AppAction>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, createSeedData);
  const value = useMemo(() => ({ data, dispatch }), [data]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useAppStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used inside AppStoreProvider');
  }
  return ctx;
}
