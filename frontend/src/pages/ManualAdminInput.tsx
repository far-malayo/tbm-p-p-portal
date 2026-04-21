import { useState, useEffect } from 'react';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import '../design/Global.css';
import '../design/Form.css';
import '../design/ManualAdminInput.css';
import AdminHeader from '../components/AdminHeader';
import Footer from '../components/Footer';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';

interface Manager {
  id: number;
  managername: string;
  email: string;
  department: string;
}

interface Application {
  application: string;
  property: string;
  remarks: string;
}

interface DropdownPropertyOption {
  value: string;
  is_default?: boolean;
}

interface OtherRequest {
  type: string;
  remarks: string;
}

interface ManualForm {
  associateName: string;
  department: string;
  position: string;
  dateHired: string;
  manager: string;
}

interface ManualRequestDetail {
  id: number;
  request_id?: string;
  request_public_token?: string;
  associate_name: string;
  department: string;
  position: string;
  date_hired?: string;
  manager?: string;
  status?: string;
  created_at?: string;
  approval_date?: string;
  completed_at?: string;
  manager_comment?: string;
  mis_remarks?: string;
  input_source?: string;
  applications?: Array<{ application: string; permission: string; remarks: string }>;
  others?: Array<{ type: string; remarks: string }>;
}

const FALLBACK_DEPARTMENTS = [
  "Housekeeping", "Front Office", "Security", "Human Resources", "Reservations",
  "Executive Office", "Room Sales", "Event Sales", "Engineering", "F&B Service",
  "F&B Kitchen", "Qsina", "Phoenix Court", "IRD", "Poolside", "JSG", "Vuebar",
  "Banquet", "Bellesoft", "Marcomm", "Finance", "RPJ Audit", "Purchasing", "MIS"
];

const FALLBACK_APPLICATIONS = [
  "OPERA", "DELPHI", "SUN SYSTEM", "VISION FOR SUN", "VISION FOR OPERA", "MATERIALS CONTROL", "MICROS POS"
];

const FALLBACK_PROPERTIES = [
  "Bellevue Manila", "Bellevue Bohol", "B Hotel Alabang", "B Hotel QC"
];

const FALLBACK_OTHER_TYPES = [
  "Email Address", "Internet Access in Workstation", "Laptop / Desktop", "Others"
];

const EMPTY_APPLICATION: Application = { application: "", property: "", remarks: "" };
const EMPTY_OTHER: OtherRequest = { type: "", remarks: "" };

export default function ManualAdminInput() {
  const location = useLocation();
  const navigate = useNavigate();
  const [managers, setManagers] = useState<Manager[]>([]);
  const [applications, setApplications] = useState<Application[]>([{ ...EMPTY_APPLICATION }]);
  const [others, setOthers] = useState<OtherRequest[]>([{ ...EMPTY_OTHER }]);
  const [loading, setLoading] = useState(false);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [departments, setDepartments] = useState<string[]>(FALLBACK_DEPARTMENTS);
  const [applicationsList, setApplicationsList] = useState<string[]>(FALLBACK_APPLICATIONS);
  const [otherTypes, setOtherTypes] = useState<string[]>(FALLBACK_OTHER_TYPES);
  const [properties, setProperties] = useState<string[]>(FALLBACK_PROPERTIES);
  const [defaultProperty, setDefaultProperty] = useState(FALLBACK_PROPERTIES[0] ?? '');
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [submittedRequestId, setSubmittedRequestId] = useState('');
  const [editRequestId, setEditRequestId] = useState('');

  const [form, setForm] = useState<ManualForm>({
    associateName: '',
    department: '',
    position: '',
    dateHired: '',
    manager: '',
  });

  const createApplicationRow = () => ({ application: '', property: defaultProperty, remarks: '' });

  const [optionCheckmarks, setOptionCheckmarks] = useState({
    approvalChecked: true,
    adminCompletedChecked: false,
  });

  const [dates, setDates] = useState({
    dateSubmitted: new Date().toISOString().split('T')[0],
    dateApprovedByManager: '',
    dateAccessCreated: '',
  });

  const [remarks, setRemarks] = useState({
    approvalRemarks: '',
  });

  const isEditMode = Boolean(editRequestId);

  const formatDateInput = (value?: string) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toISOString().split('T')[0];
  };



  // Fetch managers and dropdowns on mount
  useEffect(() => {
    axios
      .get(`/api/managers/manager-emails`)
      .then(res => setManagers(res.data.data))
      .catch(() => toast.error('Failed to load managers. Please refresh the page.'));

    axios
      .get(`/api/dropdowns`)
      .then((res) => {
        const nextDepartments = Array.isArray(res.data?.department)
          ? res.data.department.map((item: { value: string }) => item.value)
          : [];
        const nextApplications = Array.isArray(res.data?.application)
          ? res.data.application.map((item: { value: string }) => item.value)
          : [];
        const propertyOptions: DropdownPropertyOption[] = Array.isArray(res.data?.property)
          ? res.data.property.map((item: DropdownPropertyOption) => ({
              value: item.value,
              is_default: Boolean(item.is_default),
            }))
          : [];
        const nextProperties = propertyOptions.map((item) => item.value);
        const nextDefaultProperty = propertyOptions.find((item) => item.is_default)?.value ?? nextProperties[0] ?? FALLBACK_PROPERTIES[0] ?? '';
        const nextOtherTypes = Array.isArray(res.data?.other)
          ? res.data.other.map((item: { value: string }) => item.value)
          : [];

        if (nextDepartments.length) setDepartments(nextDepartments);
        if (nextApplications.length) setApplicationsList(nextApplications);
        if (nextOtherTypes.length) setOtherTypes(nextOtherTypes);
        if (nextProperties.length) setProperties(nextProperties);
        setDefaultProperty(nextDefaultProperty);
        setApplications((prev) => prev.map((item) => ({
          ...item,
          property: item.property || nextDefaultProperty,
        })));
      })
      .catch(() => {
        toast.warning('Using default form dropdown values');
      });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const requestId = params.get('editRequestId')?.trim() || '';

    if (!requestId) {
      setEditRequestId('');
      return;
    }

    let active = true;
    setEditRequestId(requestId);
    setLoadingRecord(true);

    axios
      .get(`/api/requests/requests/${requestId}/details`, { withCredentials: true })
      .then((res) => {
        if (!active) return;

        const record = res.data as ManualRequestDetail;
        const source = String(record.input_source || '').trim().toLowerCase();
        if (source !== 'manual' && source !== 'manual input') {
          toast.error('Only manual input requests can be edited');
          navigate('/repository');
          return;
        }

        setForm({
          associateName: record.associate_name || '',
          department: record.department || '',
          position: record.position || '',
          dateHired: formatDateInput(record.date_hired),
          manager: record.manager || '',
        });

        setApplications(
          record.applications && record.applications.length
            ? record.applications.map((item) => ({
                application: item.application || '',
                property: item.permission || '',
                remarks: item.remarks || '',
              }))
            : [{ ...EMPTY_APPLICATION }]
        );

        setOthers(
          record.others && record.others.length
            ? record.others.map((item) => ({
                type: item.type || '',
                remarks: item.remarks || '',
              }))
            : [{ ...EMPTY_OTHER }]
        );

        const status = String(record.status || '').trim().toLowerCase();
        setOptionCheckmarks({
          approvalChecked: status === 'approved' || status === 'completed',
          adminCompletedChecked: status === 'completed',
        });

        setDates({
          dateSubmitted: formatDateInput(record.created_at) || new Date().toISOString().split('T')[0],
          dateApprovedByManager: formatDateInput(record.approval_date),
          dateAccessCreated: formatDateInput(record.completed_at),
        });

        setRemarks({
          approvalRemarks: record.manager_comment || '',
        });
      })
      .catch((error) => {
        console.error('Error loading manual input record:', error);
        toast.error('Failed to load record for editing');
      })
      .finally(() => {
        if (active) {
          setLoadingRecord(false);
        }
      });

    return () => {
      active = false;
    };
  }, [location.search, navigate]);

  const updateForm = (field: keyof ManualForm, value: string) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const handleDepartmentChange = (value: string) => {
    updateForm('department', value);
    updateForm('manager', '');
  };

  const handleManagerChange = (managername: string) => {
    updateForm('manager', managername);
  };

  const addApplication = () => setApplications(prev => [...prev, createApplicationRow()]);
  const removeApplication = (index: number) => setApplications(prev => prev.filter((_, i) => i !== index));
  const updateApplication = (index: number, field: keyof Application, value: string) =>
    setApplications(prev => prev.map((a, i) => i === index ? { ...a, [field]: value } : a));

  const addOther = () => setOthers(prev => [...prev, { ...EMPTY_OTHER }]);
  const removeOther = (index: number) => setOthers(prev => prev.filter((_, i) => i !== index));
  const updateOther = (index: number, field: keyof OtherRequest, value: string) =>
    setOthers(prev => prev.map((o, i) => i === index ? { ...o, [field]: value } : o));

  const filteredManagers = managers.filter(m => m.department === form.department);

  const validateForm = () => {
    if (!form.associateName.trim()) {
      toast.warning("Associate name is required");
      return false;
    }
    if (form.associateName.trim().length < 3) {
      toast.warning("Associate name must be at least 3 characters");
      return false;
    }
    if (!form.department) {
      toast.warning("Please select a department");
      return false;
    }
    if (!form.position.trim()) {
      toast.warning("Position is required");
      return false;
    }
    if (!form.dateHired) {
      toast.warning("Date hired is required");
      return false;
    }
    if (!form.manager) {
      toast.warning("Please select a manager");
      return false;
    }
    if (!dates.dateSubmitted) {
      toast.warning("Date submitted is required");
      return false;
    }
    if (optionCheckmarks.approvalChecked && !dates.dateApprovedByManager) {
      toast.warning("Date approved by manager is required");
      return false;
    }
    if (optionCheckmarks.adminCompletedChecked && !dates.dateAccessCreated) {
      toast.warning("Date completed is required when admin marked the request as completed");
      return false;
    }

    for (let i = 0; i < applications.length; i++) {
      const app = applications[i];
      const hasAnyValue = app.application || app.property || app.remarks;
      if (hasAnyValue) {
        if (!app.application)    { toast.error(`Application #${i + 1}: Select application`); return false; }
        if (!app.property)        { toast.error(`Application #${i + 1}: Select property`);    return false; }
        if (!app.remarks.trim()) { toast.error(`Application #${i + 1}: Remarks required`);   return false; }
      }
    }

    for (let i = 0; i < others.length; i++) {
      const item = others[i];
      const hasAnyValue = item.type || item.remarks;
      if (hasAnyValue) {
        if (!item.type)           { toast.error(`Other request #${i + 1}: Select type`);     return false; }
        if (!item.remarks.trim()) { toast.error(`Other request #${i + 1}: Remarks required`); return false; }
      }
    }

    const hasApplication = applications.some(a => a.application && a.property && a.remarks.trim());
    const hasOther = others.some(o => o.type && o.remarks.trim());

    if (!hasApplication && !hasOther) {
      toast.error("Add at least one valid request");
      return false;
    }

    return true;
  };

  const submitRequest = async () => {
    setShowConfirm(false);
    setLoading(true);

    try {
      const payload = {
        associateName: form.associateName,
        department: form.department,
        position: form.position,
        dateHired: form.dateHired,
        managerName: form.manager,
        applications,
        others,
        isManualInput: true,
        approvalStatus: optionCheckmarks.adminCompletedChecked
          ? 'completed'
          : (optionCheckmarks.approvalChecked ? 'approved' : 'pending'),
        dateSubmitted: dates.dateSubmitted,
        dateApprovedByManager: optionCheckmarks.approvalChecked ? dates.dateApprovedByManager : null,
        dateAccessCreated: optionCheckmarks.adminCompletedChecked ? dates.dateAccessCreated : null,
        managerComment: remarks.approvalRemarks || null,
        misRemarks: null,
        misPerson: null,
      };

      const res = isEditMode
        ? await axios.put(
            `/api/manual-input/${editRequestId}`,
            payload,
            { withCredentials: true }
          )
        : await axios.post(
            `/api/manual-input`,
            payload,
            { withCredentials: true }
          );

      setSubmittedRequestId(res.data?.requestID || res.data?.request_id || '');
      toast.success(isEditMode ? 'Changes saved successfully!' : 'Record created successfully!');
      if (!isEditMode) {
        resetForm();
      }
      setShowSuccess(true);
    } catch (err: any) {
      console.error("Error submitting manual input:", err);
      toast.error(err.response?.data?.message || (isEditMode ? 'Failed to save changes. Please try again.' : 'Failed to create record. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({ associateName: '', department: '', position: '', dateHired: '', manager: '' });
    setApplications([createApplicationRow()]);
    setOthers([{ ...EMPTY_OTHER }]);
    setOptionCheckmarks({ approvalChecked: true, adminCompletedChecked: false });
    setDates({
      dateSubmitted: new Date().toISOString().split('T')[0],
      dateApprovedByManager: '',
      dateAccessCreated: '',
    });
    setRemarks({ approvalRemarks: '' });
  };

  return (
    <div>
      <AdminHeader activePage="manual-input" />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      {showSuccess && (
        <div className="success-modal-overlay" onClick={() => setShowSuccess(false)}>
          <div className="success-modal-content">
            <h2>Success</h2>
            <p>{isEditMode ? 'Changes saved successfully!' : 'Record created successfully!'}</p>
            {submittedRequestId && <p><strong>Request ID:</strong> {submittedRequestId}</p>}
            <button onClick={() => {
              setShowSuccess(false);
              if (isEditMode) {
                navigate('/repository');
                return;
              }
              resetForm();
            }}>
              {isEditMode ? 'Back to Repository' : 'Create Another Record'}
            </button>
          </div>
        </div>
      )}

      {showConfirm && (
        <div className="confirm-modal-overlay" onClick={() => setShowConfirm(false)}>
          <div className="confirm-modal-content">
            <h2>{isEditMode ? 'Confirm Changes' : 'Confirm Record Creation'}</h2>
            <p>{isEditMode ? 'Please review the information before saving the changes.' : 'Please review the information before creating the record.'}</p>
            <p><strong>Associate:</strong> {form.associateName}</p>
            <p><strong>Department:</strong> {form.department}</p>
            <p><strong>Position:</strong> {form.position}</p>
            <p><strong>Manager:</strong> {form.manager}</p>
            <p><strong>Approval Status:</strong> {optionCheckmarks.adminCompletedChecked ? 'Completed' : (optionCheckmarks.approvalChecked ? 'Approved' : 'Pending')}</p>
            {optionCheckmarks.adminCompletedChecked && (
              <p><strong>Date Completed:</strong> {dates.dateAccessCreated}</p>
            )}
            <div className="modal-buttons">
              <button onClick={() => setShowConfirm(false)} className="cancel">
                Cancel
              </button>
              <button 
                onClick={submitRequest}
                disabled={loading}
                className="confirm"
              >
                {loading ? (isEditMode ? 'Saving...' : 'Creating...') : (isEditMode ? 'Confirm & Save Changes' : 'Confirm & Create')}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="form-container">
        <div className="card form-page">
          <p>
            {isEditMode ? (
              <>Edit the manual access request record below. Fields marked with <span className="required-asterisk">*</span> are required.</>
            ) : (
              <>Create a new access request record manually. Fields marked with <span className="required-asterisk">*</span> are required.</>
            )}
          </p>

          {loadingRecord && <p>Loading record details...</p>}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (loadingRecord) return;
              if (!validateForm()) return;
              setShowConfirm(true);
            }}
          >
            {/* Associate Information */}
            <section className="assoc-info">
              <h3>Associate Information</h3>

              <label>Associate Name <span className="required-asterisk">*</span></label>
              <input
                type="text"
                maxLength={50}
                value={form.associateName}
                onChange={(e) => updateForm('associateName', e.target.value)}
                placeholder="Enter associate name"
              />

              <label>Department <span className="required-asterisk">*</span></label>
              <select
                value={form.department}
                onChange={(e) => handleDepartmentChange(e.target.value)}
              >
                <option value="">-- Select Department --</option>
                {departments.map(dept => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>

              <label>Position <span className="required-asterisk">*</span></label>
              <input
                type="text"
                maxLength={50}
                value={form.position}
                onChange={(e) => updateForm('position', e.target.value)}
                placeholder="Enter position"
              />

              <label>Date Hired <span className="required-asterisk">*</span></label>
              <input
                type="date"
                value={form.dateHired}
                onChange={(e) => updateForm('dateHired', e.target.value)}
                className={!form.dateHired ? 'empty-date-input' : ''}
              />

              <label>Manager <span className="required-asterisk">*</span></label>
              <select
                value={form.manager}
                onChange={(e) => handleManagerChange(e.target.value)}
                disabled={!form.department}
              >
                <option value="">-- Select Manager --</option>
                {filteredManagers.map(manager => (
                  <option key={manager.id} value={manager.managername}>
                    {manager.managername}
                  </option>
                ))}
              </select>
            </section>

            {/* Applications */}
            <section className="applications-section">
              <h3>Applications</h3>
              {applications.map((app, index) => (
                <div key={index} className="application-item">
                  <label>Application #{index + 1}</label>
                  <select
                    value={app.application}
                    onChange={(e) => updateApplication(index, 'application', e.target.value)}
                  >
                    <option value="">-- Select Application --</option>
                    {applicationsList.map(appName => (
                      <option key={appName} value={appName}>{appName}</option>
                    ))}
                  </select>

                  <label>Property</label>
                  <select
                    value={app.property}
                    onChange={(e) => updateApplication(index, 'property', e.target.value)}
                  >
                    <option value="">-- Select Property --</option>
                    {properties.map(prop => (
                      <option key={prop} value={prop}>{prop}</option>
                    ))}
                  </select>

                  <label>Permission & Rights</label>
                  <textarea
                    value={app.remarks}
                    onChange={(e) => updateApplication(index, 'remarks', e.target.value)}
                    placeholder="Enter permission and rights"
                  />

                  {applications.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeApplication(index)}
                      className="remove-btn"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addApplication}
                className="add-btn"
              >
                + Add Application
              </button>
            </section>

            {/* Other Requests */}
            <section className="other-requests-section">
              <h3>Other Requests</h3>
              {others.map((other, index) => (
                <div key={index} className="other-item">
                  <label>Request #{index + 1}</label>
                  <select
                    value={other.type}
                    onChange={(e) => updateOther(index, 'type', e.target.value)}
                  >
                    <option value="">-- Select Type --</option>
                    {otherTypes.map(type => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>

                  <label>Remarks</label>
                  <textarea
                    value={other.remarks}
                    onChange={(e) => updateOther(index, 'remarks', e.target.value)}
                    placeholder="Enter remarks"
                  />

                  {others.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeOther(index)}
                      className="remove-btn"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addOther}
                className="add-btn"
              >
                + Add Other Request
              </button>
            </section>

            {/* Dates */}
            <section className="assoc-info">
              <h3>Dates</h3>
              <label>Date Submitted <span className="required-asterisk">*</span></label>
              <input
                type="date"
                value={dates.dateSubmitted}
                onChange={(e) => setDates(prev => ({ ...prev, dateSubmitted: e.target.value }))}
                className={!dates.dateSubmitted ? 'empty-date-input' : ''}
              />

              {optionCheckmarks.approvalChecked && (
                <>
                  <label>Date Approved by Manager <span className="required-asterisk">*</span></label>
                  <input
                    type="date"
                    value={dates.dateApprovedByManager}
                    onChange={(e) => setDates(prev => ({ ...prev, dateApprovedByManager: e.target.value }))}
                    className={!dates.dateApprovedByManager ? 'empty-date-input' : ''}
                  />
                </>
              )}

              {optionCheckmarks.adminCompletedChecked && (
                <>
                  <label>Date Completed <span className="required-asterisk">*</span></label>
                  <input
                    type="date"
                    value={dates.dateAccessCreated}
                    onChange={(e) => setDates(prev => ({ ...prev, dateAccessCreated: e.target.value }))}
                    className={!dates.dateAccessCreated ? 'empty-date-input' : ''}
                  />
                </>
              )}
            </section>

            {/* Options */}
            <section className="options-section">
              
              <div className="checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    checked={optionCheckmarks.approvalChecked}
                    onChange={(e) =>
                      setOptionCheckmarks(prev => ({
                        ...prev,
                        approvalChecked: e.target.checked,
                        adminCompletedChecked: e.target.checked ? prev.adminCompletedChecked : false,
                      }))
                    }
                  />
                  <span>Manager has approved this request</span>
                </label>
              </div>

              <div className="checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    checked={optionCheckmarks.adminCompletedChecked}
                    onChange={(e) =>
                      setOptionCheckmarks(prev => ({
                        ...prev,
                        approvalChecked: e.target.checked ? true : prev.approvalChecked,
                        adminCompletedChecked: e.target.checked,
                      }))
                    }
                  />
                  <span>Admin has completed this request</span>
                </label>
              </div>

              {optionCheckmarks.approvalChecked && (
                <div className="remarks-input">
                  <label>Manager Approval Remarks</label>
                  <textarea
                    value={remarks.approvalRemarks}
                    onChange={(e) => setRemarks(prev => ({ ...prev, approvalRemarks: e.target.value }))}
                    placeholder="Enter remarks about manager approval"
                  />
                </div>
              )}
            </section>

            {/* Submit Button */}
            <div className="form-actions">
              <button
                type="submit"
                disabled={loading || loadingRecord}
                className="submit-btn"
              >
                {loading ? (isEditMode ? 'Saving Changes...' : 'Creating Record...') : (isEditMode ? 'Save Changes' : 'Create Record')}
              </button>
            </div>
          </form>
        </div>
      </div>

      <Footer />
    </div>
  );
}
