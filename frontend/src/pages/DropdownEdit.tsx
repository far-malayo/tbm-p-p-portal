import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import axios from 'axios';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import '../design/Global.css';
import '../design/DropdownEdit.css';
import Header from '../components/AdminHeader';
import Footer from '../components/Footer';


type Category = 'application' | 'property' | 'department' | 'other';

interface DropdownItem {
  id: number;
  category: Category;
  value: string;
  is_default?: boolean;
  created_at?: string;
}

const CATEGORY_LABELS: Record<Category, string> = {
  application: 'Applications',
  property: 'Properties',
  department: 'Departments',
  other: 'Other Requests',
};

const CATEGORY_ORDER: Category[] = ['application', 'property', 'department', 'other'];

export default function DropdownEdit() {
  const [items, setItems] = useState<DropdownItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openDropdown, setOpenDropdown] = useState<number | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 });
  const [dropdownItem, setDropdownItem] = useState<DropdownItem | null>(null);
  const [showAddCategoryMenu, setShowAddCategoryMenu] = useState(false);
  const [addCategoryPosition, setAddCategoryPosition] = useState({ top: 0, left: 0 });
  const [addCategoryMenuWidth, setAddCategoryMenuWidth] = useState(0);
  const [addCategoryLabel, setAddCategoryLabel] = useState(CATEGORY_LABELS.application);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [newCategory, setNewCategory] = useState<Category>('application');
  const [newValue, setNewValue] = useState('');

  const [selectedItem, setSelectedItem] = useState<DropdownItem | null>(null);
  const [editCategory, setEditCategory] = useState<Category>('application');
  const [editValue, setEditValue] = useState('');
  const [editIsDefault, setEditIsDefault] = useState(false);

  const fetchItems = async () => {
    try {
      const res = await axios.get(`/api/dropdowns/manage`, { withCredentials: true });
      setItems(res.data.data ?? []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load dropdown options');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  useEffect(() => {
    if (openDropdown === null) return;

    const closeDropdown = () => {
      setOpenDropdown(null);
      setDropdownItem(null);
    };

    window.addEventListener('scroll', closeDropdown, true);
    window.addEventListener('resize', closeDropdown);

    return () => {
      window.removeEventListener('scroll', closeDropdown, true);
      window.removeEventListener('resize', closeDropdown);
    };
  }, [openDropdown]);

    useEffect(() => {
      if (!showAddCategoryMenu) return;

      const closeMenu = () => setShowAddCategoryMenu(false);

      window.addEventListener('scroll', closeMenu, true);
      window.addEventListener('resize', closeMenu);

      return () => {
        window.removeEventListener('scroll', closeMenu, true);
        window.removeEventListener('resize', closeMenu);
      };
    }, [showAddCategoryMenu]);

  const groupedItems = useMemo(() => {
    const grouped: Record<Category, DropdownItem[]> = {
      application: [],
      property: [],
      department: [],
      other: [],
    };

    for (const item of items) {
      grouped[item.category].push(item);
    }

    return grouped;
  }, [items]);

  const handleDropdownToggle = (event: MouseEvent<HTMLSpanElement>, item: DropdownItem) => {
    event.stopPropagation();

    if (openDropdown === item.id) {
      setOpenDropdown(null);
      setDropdownItem(null);
      return;
    }

    const triggerRect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 136;
    const menuHeight = 92;
    const edgePadding = 8;

    const left = Math.min(
      window.innerWidth - menuWidth - edgePadding,
      Math.max(edgePadding, triggerRect.left)
    );

    const top = triggerRect.bottom + 6 + menuHeight > window.innerHeight - edgePadding
      ? Math.max(edgePadding, triggerRect.top - menuHeight - 6)
      : triggerRect.bottom + 6;

    setDropdownPosition({ top, left });
    setDropdownItem(item);
    setOpenDropdown(item.id);
  };

  const openAddModal = (category: Category) => {
    setNewCategory(category);
    setAddCategoryLabel(CATEGORY_LABELS[category]);
    setNewValue('');
    setShowAddModal(true);
    setShowAddCategoryMenu(false);
  };

  const handleAddCategoryToggle = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    if (showAddCategoryMenu) {
      setShowAddCategoryMenu(false);
      return;
    }

    const triggerRect = event.currentTarget.getBoundingClientRect();
    const menuWidth = triggerRect.width;
    const menuHeight = 176;
    const edgePadding = 8;

    const left = Math.min(
      window.innerWidth - menuWidth - edgePadding,
      Math.max(edgePadding, triggerRect.left)
    );

    const top = triggerRect.bottom + 6 + menuHeight > window.innerHeight - edgePadding
      ? Math.max(edgePadding, triggerRect.top - menuHeight - 6)
      : triggerRect.bottom + 6;

    setAddCategoryMenuWidth(menuWidth);
    setAddCategoryPosition({ top, left });
    setShowAddCategoryMenu(true);
  };

  const selectAddCategory = (category: Category) => {
    setNewCategory(category);
    setAddCategoryLabel(CATEGORY_LABELS[category]);
    setShowAddCategoryMenu(false);
  };

  const handleAdd = async () => {
    const value = newValue.trim();
    if (!value) {
      toast.warning('Option value is required');
      return;
    }

    try {
      await axios.post(
        `/api/dropdowns`,
        { category: newCategory, value },
        { withCredentials: true }
      );
      toast.success('Dropdown option added');
      setShowAddModal(false);
      setNewValue('');
      fetchItems();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add dropdown option');
    }
  };

  const openEditModal = (item: DropdownItem) => {
    setSelectedItem(item);
    setEditCategory(item.category);
    setEditValue(item.value);
    setEditIsDefault(Boolean(item.is_default));
    setShowEditModal(true);
  };

  const handleEdit = async () => {
    if (!selectedItem) return;

    const value = editValue.trim();
    if (!value) {
      toast.warning('Option value is required');
      return;
    }

    try {
      await axios.put(
        `/api/dropdowns/${selectedItem.id}`,
        { category: editCategory, value, is_default: editCategory === 'property' ? editIsDefault : false },
        { withCredentials: true }
      );
      toast.success('Dropdown option updated');
      setShowEditModal(false);
      setSelectedItem(null);
      fetchItems();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update dropdown option');
    }
  };

  const handleDelete = async () => {
    if (!selectedItem) return;

    try {
      await axios.delete(`/api/dropdowns/${selectedItem.id}`, { withCredentials: true });
      toast.success('Dropdown option deleted');
      setShowDeleteModal(false);
      setSelectedItem(null);
      fetchItems();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete dropdown option');
    }
  };

  return (
    <div className="de-page">
      <Header activePage="dropdown-edit" />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <main className="de-main">
        

        {loading ? (
          <div className="de-loading-card">Loading dropdown options...</div>
        ) : (
          <div className="de-grid">
            {CATEGORY_ORDER.map((category) => (
              <section key={category} className="de-card">
                <div className="de-card-head">
                  <h3>{CATEGORY_LABELS[category]}</h3>
                  <button className="de-add-btn" onClick={() => openAddModal(category)}>
                    + Add
                  </button>
                </div>
                <span className="de-section-rule" />
                {groupedItems[category].length === 0 ? (
                  <p className="de-empty">No options yet.</p>
                ) : (
                  <div className="de-list">
                    {groupedItems[category].map((item) => (
                      <div key={item.id} className="de-list-item">
                          <span className="de-item-value">
                            {item.value}
                            {item.category === 'property' && item.is_default && (
                              <span className="de-default-badge">Default</span>
                            )}
                          </span>
                        <span
                          className="de-ellipsis"
                          onClick={(event) => handleDropdownToggle(event, item)}
                        >•••</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </main>

      {openDropdown !== null && dropdownItem && (
        <div
          className="de-dropdown-layer"
          onClick={() => {
            setOpenDropdown(null);
            setDropdownItem(null);
          }}
        >
          <div
            className="de-dropdown-menu"
            style={{ top: dropdownPosition.top, left: dropdownPosition.left }}
            onClick={(event) => event.stopPropagation()}
          >
            <span
              className="de-dropdown-item"
              onClick={() => {
                openEditModal(dropdownItem);
                setOpenDropdown(null);
                setDropdownItem(null);
              }}
            >
              Edit
            </span>
            <span
              className="de-dropdown-item delete"
              onClick={() => {
                setSelectedItem(dropdownItem);
                setShowDeleteModal(true);
                setOpenDropdown(null);
                setDropdownItem(null);
              }}
            >
              Delete
            </span>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="de-modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="de-modal" onClick={(e) => e.stopPropagation()}>
            <p className="de-modal-title">Add Dropdown Option</p>

            <label className="de-label">Category</label>
            <button
              type="button"
              className="de-select-trigger"
              onClick={handleAddCategoryToggle}
            >
              <span>{addCategoryLabel}</span>
              <span className="de-select-caret">▾</span>
            </button>

            <label className="de-label">Value</label>
            <input
              className="de-input"
              maxLength={120}
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              placeholder="Enter option label"
            />

            <div className="de-modal-actions">
              <button className="de-save-btn" onClick={handleAdd}>Save</button>
              <button className="de-cancel-btn" onClick={() => setShowAddModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showAddModal && showAddCategoryMenu && (
        <div
          className="de-dropdown-layer de-dropdown-layer--modal"
          onClick={() => setShowAddCategoryMenu(false)}
        >
          <div
            className="de-dropdown-menu"
            style={{ top: addCategoryPosition.top, left: addCategoryPosition.left, width: addCategoryMenuWidth }}
            onClick={(event) => event.stopPropagation()}
          >
            {CATEGORY_ORDER.map((category) => (
              <span
                key={category}
                className="de-dropdown-item"
                onClick={() => selectAddCategory(category)}
              >
                {CATEGORY_LABELS[category]}
              </span>
            ))}
          </div>
        </div>
      )}

      {showEditModal && selectedItem && (
        <div className="de-modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="de-modal" onClick={(e) => e.stopPropagation()}>
            <p className="de-modal-title">Edit Dropdown Option</p>

            <label className="de-label">Category</label>
            <select
              className="de-input"
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value as Category)}
            >
              {CATEGORY_ORDER.map((category) => (
                <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>
              ))}
            </select>

            <label className="de-label">Value</label>
            <input
              className="de-input"
              maxLength={120}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
            />

            {editCategory === 'property' && (
              <label className="de-checkbox-row">
                <input
                  type="checkbox"
                  checked={editIsDefault}
                  onChange={(e) => setEditIsDefault(e.target.checked)}
                />
                <span>Default property</span>
              </label>
            )}

            <div className="de-modal-actions">
              <button className="de-save-btn" onClick={handleEdit}>Save</button>
              <button className="de-cancel-btn" onClick={() => setShowEditModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && selectedItem && (
        <div className="de-modal-overlay" onClick={() => setShowDeleteModal(false)}>
          <div className="de-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Confirm Delete</h3>
            <p>
              Delete <strong>{selectedItem.value}</strong> from <strong>{CATEGORY_LABELS[selectedItem.category]}</strong>?
              This action cannot be undone.
            </p>
            <div className="de-confirm-actions">
              <button className="de-confirm-delete" onClick={handleDelete}>Delete</button>
              <button
                className="de-confirm-cancel"
                onClick={() => {
                  setShowDeleteModal(false);
                  setSelectedItem(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
