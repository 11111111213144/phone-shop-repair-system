import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createUserApi,
  listUsersApi,
  updateUserApi,
} from '../../api/users.api';
import { formatDate } from '../../components/formatters';
import { Modal } from '../../components/Modal';
import {
  USER_ROLES,
  type ManagedUser,
  type UserRole,
} from '../../types';
import { useAuth } from './useAuth';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: USER_ROLES.MANAGER, label: 'ผู้จัดการ (Manager)' },
  { value: USER_ROLES.SALES, label: 'พนักงานขาย (Sales)' },
  { value: USER_ROLES.TECHNICIAN, label: 'ช่างซ่อม (Technician)' },
  { value: USER_ROLES.CUSTOMER, label: 'ลูกค้า (Customer)' },
];

const ROLE_BADGE_MAP: Record<UserRole, { label: string; className: string }> = {
  manager: {
    label: 'ผู้จัดการ',
    className: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  sales: {
    label: 'พนักงานขาย',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  technician: {
    label: 'ช่างซ่อม',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  customer: {
    label: 'ลูกค้า',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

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
        if (!cancelled) {
          setIsLoading(false);
        }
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
        setBannerMessage(`อัปเดตข้อมูล "${fullName.trim()}" เรียบร้อยแล้ว`);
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
        setBannerMessage(`สร้างบัญชี "${fullName.trim()}" เรียบร้อยแล้ว`);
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
      setBannerMessage(
        `${!target.isActive ? 'เปิดใช้งาน' : 'ระงับบัญชี'} "${target.fullName}" เรียบร้อยแล้ว`,
      );
      await refreshUsers();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'เปลี่ยนสถานะบัญชีไม่สำเร็จ',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            จัดการผู้ใช้งานและสิทธิ์
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            สร้างบัญชีพนักงานขาย ช่างซ่อม กำหนดความถนัด และเปิด/ระงับสิทธิ์การใช้งาน (เฉพาะ Manager)
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 self-start sm:self-auto cursor-pointer"
        >
          + เพิ่มผู้ใช้งาน
        </button>
      </div>

      {bannerMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-2">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setRoleFilter('')}
              className={`rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer ${
                roleFilter === ''
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              ทั้งหมด ({users.length})
            </button>
            {ROLE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRoleFilter(opt.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  roleFilter === opt.value
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {ROLE_BADGE_MAP[opt.value].label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อหรืออีเมล..."
            className="w-full md:w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            กำลังโหลดรายชื่อผู้ใช้งาน...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
            ไม่พบผู้ใช้งานที่ตรงกับเงื่อนไข
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left text-sm border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-2.5 pr-3">ชื่อ / อีเมล</th>
                  <th className="py-2.5 pr-3">บทบาท</th>
                  <th className="py-2.5 pr-3">ข้อมูลเพิ่มเติม</th>
                  <th className="py-2.5 pr-3">สถานะ</th>
                  <th className="py-2.5 pr-3">สร้างเมื่อ</th>
                  <th className="py-2.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const badge = ROLE_BADGE_MAP[u.role];
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-slate-900">
                          {u.fullName}{' '}
                          {isSelf && (
                            <span className="text-xs text-sky-600">(คุณ)</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600">
                        {u.technician?.specialty
                          ? `ความถนัด: ${u.technician.specialty}`
                          : u.customer?.phone
                            ? `โทร: ${u.customer.phone}`
                            : '-'}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {u.isActive ? 'เปิดใช้งาน' : 'ระงับบัญชี'}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-500">
                        {formatDate(u.createdAt)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            แก้ไข
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => void handleToggleActive(u)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-40 ${
                              u.isActive
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {u.isActive ? 'ระงับ' : 'เปิดใช้'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create / Edit User Modal */}
      <Modal
        open={isModalOpen}
        title={editingUser ? 'แก้ไขข้อมูลผู้ใช้งาน' : 'เพิ่มผู้ใช้งานใหม่'}
        onClose={() => setIsModalOpen(false)}
      >
        {modalError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {modalError}
          </div>
        )}
        <form onSubmit={handleSaveUser} className="space-y-4">
          <div>
            <label
              htmlFor="user-email"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              อีเมล *
            </label>
            <input
              id="user-email"
              type="email"
              required
              disabled={Boolean(editingUser)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@phoneshop.local"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="user-fullname"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              ชื่อ-นามสกุล *
            </label>
            <input
              id="user-fullname"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="สมชาย พนักงานดี"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="user-role"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                บทบาท (Role) *
              </label>
              <select
                id="user-role"
                value={role}
                disabled={editingUser?.id === currentUser?.id}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="user-password"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                {editingUser ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน *'}
              </label>
              <input
                id="user-password"
                type="password"
                required={!editingUser}
                minLength={editingUser && !password ? undefined : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="อย่างน้อย 6 ตัวอักษร"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {role === USER_ROLES.TECHNICIAN && (
            <div>
              <label
                htmlFor="user-specialty"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                ความถนัดของช่างซ่อม (ไม่บังคับ)
              </label>
              <input
                id="user-specialty"
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="เช่น ซ่อมเมนบอร์ด iPhone, เปลี่ยนจอ OLED"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
          )}

          {!editingUser && role === USER_ROLES.CUSTOMER && (
            <div>
              <label
                htmlFor="user-phone"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                เบอร์โทรศัพท์ลูกค้า (ไม่บังคับ)
              </label>
              <input
                id="user-phone"
                type="tel"
                minLength={phone ? 9 : undefined}
                maxLength={15}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0891234567"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
