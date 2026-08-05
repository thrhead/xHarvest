import { create } from 'zustand';
import { Field, Crop, Task } from '../types';
import * as fb from '../services/firebase';
import { adjustTasksForWeather } from '../services/taskWeather';

interface AppState {
  uid: string | null;
  fields: Field[];
  crops: Crop[];
  tasks: Task[];
  loading: boolean;
  lastWeatherAdjust: Date | null;

  init: () => Promise<void>;
  refreshFields: () => Promise<void>;
  refreshTasks: () => Promise<void>;
  addField: (data: Omit<Field, 'id' | 'createdAt'>) => Promise<string>;
  completeTask: (taskId: string) => Promise<void>;
  runWeatherAdjust: () => Promise<number>;
}

export const useAppStore = create<AppState>((set, get) => ({
  uid: null,
  fields: [],
  crops: [],
  tasks: [],
  loading: false,
  lastWeatherAdjust: null,

  init: async () => {
    set({ loading: true });
    try {
      const { uid } = await fb.signInAnonymously();
      set({ uid });
      await get().refreshFields();
      await get().refreshTasks();
    } finally {
      set({ loading: false });
    }
  },

  refreshFields: async () => {
    const uid = get().uid;
    if (!uid) return;
    const fields = await fb.getFields(uid);
    set({ fields });
  },

  refreshTasks: async () => {
    const uid = get().uid;
    if (!uid) return;
    const tasks = await fb.getTasks(uid, {
      status: ['pending', 'rescheduled'],
    });
    set({ tasks });
  },

  addField: async (data) => {
    const id = await fb.createField(data);
    await get().refreshFields();
    return id;
  },

  completeTask: async (taskId) => {
    await fb.completeTask(taskId);
    await get().refreshTasks();
  },

  runWeatherAdjust: async () => {
    const { uid, fields, tasks } = get();
    if (!uid || !tasks.length) return 0;

    const locMap = new Map(
      fields.map((f) => [f.id, f.location] as const)
    );
    const { updated, shiftedCount } = await adjustTasksForWeather(
      tasks,
      locMap,
      uid
    );
    set({ tasks: updated, lastWeatherAdjust: new Date() });
    return shiftedCount;
  },
}));
