import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import {
  createUserApi,
  listUsersApi,
  updateUserApi,
} from '../../api/users.api';
import { formatDate } from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/useToast';
import {
  USER_ROLES,
  type ManagedUser,
  type UserRole,
} from '../../types';
import { useAuth } from './useAuth';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: USER_ROLES.MANAGER, label: 'ผู้จัดการร้าน (Manager)' },
  { value: USER_ROLES.SALES, label: 'พนักงานขาย (Sales)' },
  { value: USER_ROLES.TECHNICIAN, label: 'ช่างซ่อม (Technician)' },
  { value: USER_ROLES.CUSTOMER, label: 'ลูกค้า (Customer)' },
];

const ROLE_BADGE_MAP: Record<UserRole, { label: string; className: string }> = {
  manager: {
    label: 'ผู้จัดการร้าน',
    className: 'bg-indigo-100 text-indigo-800',
  },
  sales: {
    label: 'พนักงานขาย',
    className: 'bg-blue-100 text-blue-800',
  },
  technician: {
    label: 'ช่างซ่อม',
    className: 'bg-violet-100 text-violet-800',
  },
  customer: {
    label: 'ลูกค้า',
    className: 'bg-emerald-100 text-emerald-800',
  },
};

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [roleFilter, setRoleFilter] = useState<'' | UserRole>('');
  const [search, setSearch] = useState('');

  // Create / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>(USER_ROLES.SALES);
  const [specialty, setSpecialty] = useState('');
  const [phone, setPhone] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const refreshUsers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await listUsersApi();
      setUsers(res.data ?? []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    listUsersApi()
      .then((res) => {
        if (cancelled) return;
        setUsers(res.data ?? []);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (!keyword) return true;
      return `${u.fullName} ${u.email}`.toLowerCase().includes(keyword);
    });
  }, [users, roleFilter, search]);

  function openCreateModal() {
    setEditingUser(null);
    setEmail('');
    setFullName('');
    setPassword('');
    setRole(USER_ROLES.SALES);
    setSpecialty('');
    setPhone('');
    setModalError(null);
    setIsModalOpen(true);
  }

  function openEditModal(target: ManagedUser) {
    setEditingUser(target);
    setEmail(target.email);
    setFullName(target.fullName);
    setPassword('');
    setRole(target.role);
    setSpecialty(target.technician?.specialty ?? '');
    setPhone(target.customer?.phone ?? '');
    setModalError(null);
    setIsModalOpen(true);
  }

  async function handleSaveUser(event: FormEvent) {
    event.preventDefault();
    setModalError(null);
    setIsSaving(true);

    try {
      if (editingUser) {
        await updateUserApi(editingUser.id, {
          fullName: fullName.trim(),
          role,
          ...(password.trim() ? { password: password.trim() } : {}),
          ...(role === USER_ROLES.TECHNICIAN
            ? { specialty: specialty.trim() }
            : {}),
        });
        addToast('อัปเดตข้อมูลผู้ใช้แล้ว', fullName.trim(), 'success');
      } else {
        await createUserApi({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          role,
          ...(role === USER_ROLES.TECHNICIAN && specialty.trim()
            ? { specialty: specialty.trim() }
            : {}),
          ...(role === USER_ROLES.CUSTOMER && phone.trim()
            ? { phone: phone.trim() }
            : {}),
        });
        addToast('สร้างผู้ใช้งานสำเร็จ', fullName.trim(), 'success');
      }

      setIsModalOpen(false);
      await refreshUsers();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'บันทึกข้อมูลผู้ใช้งานไม่สำเร็จ',
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(target: ManagedUser) {
    setLoadError(null);
    try {
      await updateUserApi(target.id, { isActive: !target.isActive });
      addToast(
        !target.isActive ? 'เปิดใช้งานบัญชีแล้ว' : 'ระงับบัญชีแล้ว',
        target.fullName,
        'info',
      );
      await refreshUsers();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'เปลี่ยนสถานะบัญชีไม่สำเร็จ',
      );
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            จัดการผู้ใช้งานและสิทธิ์ (Users &amp; Roles)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            กำหนดบทบาทพนักงาน ความถนัดช่าง และเปิด/ระงับสิทธิ์เข้าใช้งาน
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" /> เพิ่มผู้ใช้งาน
        </button>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {loadError}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setRoleFilter('')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              roleFilter === ''
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            ทั้งหมด ({users.length})
          </button>
          {ROLE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRoleFilter(opt.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                roleFilter === opt.value
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {ROLE_BADGE_MAP[opt.value].label}
            </button>
          ))}
        </div>

        <div className="relative md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อหรืออีเมล..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-blue-500"
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-slate-400">
            กำลังโหลดรายชื่อผู้ใช้งาน...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            ไม่พบผู้ใช้งานตามเงื่อนไข
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-3.5 font-semibold">ชื่อ-นามสกุล / อีเมล</th>
                  <th className="p-3.5 font-semibold">บทบาท (Role)</th>
                  <th className="p-3.5 font-semibold">ข้อมูลเพิ่มเติม</th>
                  <th className="p-3.5 font-semibold">วันที่สร้าง</th>
                  <th className="p-3.5 font-semibold">สถานะ</th>
                  <th className="p-3.5 font-semibold text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const badge = ROLE_BADGE_MAP[u.role];
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="p-3.5">
                        <div className="font-bold text-slate-900">
                          {u.fullName}
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] font-semibold text-blue-600">
                              (คุณ)
                            </span>
                          )}
                        </div>
                        <div className="text-slate-400">{u.email}</div>
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-600">
                        {u.technician?.specialty
                          ? `ความถนัด: ${u.technician.specialty}`
                          : u.customer?.phone
                            ? `โทร: ${u.customer.phone}`
                            : '-'}
                      </td>
                      <td className="p-3.5 text-slate-500">
                        {formatDate(u.createdAt)}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`font-bold ${
                            u.isActive ? 'text-emerald-600' : 'text-red-500'
                          }`}
                        >
                          {u.isActive ? 'ใช้งานอยู่' : 'ระงับสิทธิ์'}
                        </span>
                      </td>
                      <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> แก้ไข
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(u)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold text-slate-700 cursor-pointer"
                          >
                            {u.isActive ? 'ระงับ' : 'เปิดใช้งาน'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit User Modal */}
      <Modal
        open={isModalOpen}
        title={editingUser ? 'แก้ไขข้อมูลผู้ใช้งาน' : 'เพิ่มผู้ใช้งานใหม่'}
        onClose={() => setIsModalOpen(false)}
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          {modalError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {modalError}
            </div>
          )}

          {!editingUser && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                อีเมล
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@phoneshop.local"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ชื่อ-นามสกุล
            </label>
            <input
              required
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {editingUser
                ? 'รหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)'
                : 'รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)'}
            </label>
            <input
              required={!editingUser}
              minLength={8}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              บทบาท (Role)
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {role === USER_ROLES.TECHNICIAN && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ความถนัด (Specialty)
              </label>
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="เช่น จอและเมนบอร์ด"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          )}

          {!editingUser && role === USER_ROLES.CUSTOMER && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เบอร์โทรศัพท์
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812345678"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isSaving ? 'กำลังบันทึก...' : 'บันทึกผู้ใช้งาน'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
