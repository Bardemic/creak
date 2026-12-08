import { createContext, useContext, useReducer, type Dispatch, type ReactNode } from 'react';
import { createInitialState } from '../data/seed';
import type {
  AlertEvent,
  AppState,
  Channel,
  Incident,
  IncidentUpdate,
  MemberRole,
  Monitor,
} from '../types';

export type Action =
  | { type: 'monitor/togglePause'; id: string }
  | { type: 'monitor/add'; monitor: Monitor }
  | { type: 'incident/addUpdate'; incidentId: string; update: IncidentUpdate }
  | { type: 'routing/toggle'; event: AlertEvent; channel: Channel }
  | { type: 'policy/select'; policyId: string }
  | { type: 'member/setRole'; memberId: string; role: MemberRole };

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'monitor/togglePause':
      return {
        ...state,
        monitors: state.monitors.map((m) => (m.id === action.id ? { ...m, paused: !m.paused } : m)),
      };

    case 'monitor/add':
      return { ...state, monitors: [...state.monitors, action.monitor] };

    case 'incident/addUpdate':
      return {
        ...state,
        incidents: state.incidents.map((incident: Incident) =>
          incident.id === action.incidentId
            ? { ...incident, status: action.update.status, updates: [...incident.updates, action.update] }
            : incident,
        ),
      };

    case 'routing/toggle': {
      const current = state.settings.routing[action.event];
      const next = current.includes(action.channel)
        ? current.filter((channel) => channel !== action.channel)
        : [...current, action.channel];
      return {
        ...state,
        settings: {
          ...state.settings,
          routing: { ...state.settings.routing, [action.event]: next },
        },
      };
    }

    case 'policy/select':
      return { ...state, settings: { ...state.settings, activePolicyId: action.policyId } };

    case 'member/setRole':
      return {
        ...state,
        settings: {
          ...state.settings,
          members: state.settings.members.map((member) =>
            member.id === action.memberId ? { ...member, role: action.role } : member,
          ),
        },
      };

    default:
      return state;
  }
}

interface StoreValue {
  state: AppState;
  dispatch: Dispatch<Action>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  return <StoreContext.Provider value={{ state, dispatch }}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return value;
}
