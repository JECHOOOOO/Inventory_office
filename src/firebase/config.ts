import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

export const firebaseConfig = {
  projectId: 'inventoryoffice-dfacc',
  appId: '1:235791480141:web:f3feb59e410ac5740cf304',
  storageBucket: 'inventoryoffice-dfacc.firebasestorage.app',
  apiKey: 'AIzaSyAnGQCB-T7ByB74ZRMOcGTiidYX77zrMcw',
  authDomain: 'inventoryoffice-dfacc.firebaseapp.com',
  messagingSenderId: '235791480141',
  measurementId: 'G-QMQMGMWJ87',
};

export const firebaseApp = initializeApp(firebaseConfig);

function createFirestore(): Firestore {
  try {
    return initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    return getFirestore(firebaseApp);
  }
}

export const firestoreDb = createFirestore();
