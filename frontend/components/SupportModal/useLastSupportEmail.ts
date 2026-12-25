import type { FormInstance } from 'antd';
import { useCallback, useEffect, useRef } from 'react';

import { useElectronApi } from '@/hooks';
import type { ElectronStore } from '@/types/ElectronApi';
import { logToElectron } from '@/utils/electronWindow';

const STORE_KEY: keyof ElectronStore = 'lastSupportEmail';

type EmailForm = Pick<
  FormInstance<{ email: string }>,
  'isFieldTouched' | 'setFieldsValue'
>;

// Takes no error: its message could quote the address.
const logFailure = (action: 'read' | 'save') => {
  const message = `Failed to ${action} the last support email`;
  console.error(message);
  logToElectron(message);
};

/** Fills in the last sent address each time the form opens, and returns a function that saves a new one. */
export const useLastSupportEmail = (open: boolean, form: EmailForm) => {
  const { store } = useElectronApi();

  // `store` is a new object on every provider render, which must not re-run the fill.
  const storeRef = useRef(store);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    if (!open) return;

    let isClosed = false;
    const fillEmail = async () => {
      try {
        const email = await storeRef.current?.get?.(STORE_KEY);
        if (isClosed || typeof email !== 'string' || !email) return;
        if (form.isFieldTouched('email')) return;
        form.setFieldsValue({ email });
      } catch {
        logFailure('read');
      }
    };
    fillEmail();

    return () => {
      isClosed = true;
    };
  }, [open, form]);

  return useCallback(async (email: string) => {
    try {
      await storeRef.current?.set?.(STORE_KEY, email);
    } catch {
      logFailure('save');
    }
  }, []);
};
