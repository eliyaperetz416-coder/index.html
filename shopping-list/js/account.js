// "Delete my account": leaves every list (lists the user owns are deleted for everyone,
// as "delete list" does), removes the user's join records, then deletes the sign-in
// account itself. Needs a connection.
import { state } from './state.js';
import { t } from './i18n.js';
import { showToast } from './ui.js';
import { leaveList, deleteList } from './sync.js';

const FB = () => window.FB;

export async function deleteAccount() {
  if (!navigator.onLine) { showToast(t().renewNeedsNetwork); return false; }
  const uid = state.user?.uid;
  if (!uid) return false;
  const lists = [...state.lists];
  try {
    for (const list of lists) {
      // The "I joined with this code" record is the user's own; remove it while still a member.
      await FB().deleteDoc(FB().doc(FB().db, 'lists', list.id, 'joins', uid)).catch(() => {});
      const ok = list.ownerUid === uid ? await deleteList(list.id) : await leaveList(list.id);
      if (!ok) throw new Error('list cleanup failed');
    }
    await FB().deleteDoc(FB().doc(FB().db, 'users', uid)).catch(() => {});
    await FB().auth.currentUser.delete();
    showToast(t().deleteAccountDone);
    return true;
  } catch (err) {
    console.error('Account deletion failed:', err);
    // Usually "requires recent login": the data is gone; signing in again and repeating
    // finishes the job (with no lists left it goes straight to deleting the account).
    showToast(t().deleteAccountFailed);
    if (err?.code === 'auth/requires-recent-login') FB().signOutUser();
    return false;
  }
}
