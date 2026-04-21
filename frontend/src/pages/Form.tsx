import { useEffect, useState } from 'react';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import '../design/Global.css';
import '../design/Form.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import axios from 'axios';

interface Manager {
  id: number;
  managername: string;
  email: string;
  department: string;
}

interface Application {
  application: string;
  permission: string;
  remarks: string;
}

interface OtherRequest {
  type: string;
  remarks: string;
}

interface DropdownPropertyOption {
  value: string;
  is_default?: boolean;
}



interface AssociateForm {
  associateName: string;
  requesterEmail: string;
  department: string;
  propertyEmployed: string;
  position: string;
  dateHired: string;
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

const EMPTY_APPLICATION: Application = { application: "", permission: "", remarks: "" };
const EMPTY_OTHER: OtherRequest = { type: "", remarks: "" };


export default function Form() {
  const [page, setPage] = useState(1);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [managers, setManagers] = useState<Manager[]>([]);
  const [selectedManager, setSelectedManager] = useState<Manager | null>(null);
  const [applications, setApplications] = useState<Application[]>([{ ...EMPTY_APPLICATION }]);
  const [others, setOthers] = useState<OtherRequest[]>([{ ...EMPTY_OTHER }]);
  const [, setLoading] = useState(false);
  const [submittedRequestId, setSubmittedRequestId] = useState('');
  const [departments, setDepartments] = useState<string[]>(FALLBACK_DEPARTMENTS);
  const [applicationsList, setApplicationsList] = useState<string[]>(FALLBACK_APPLICATIONS);
  const [properties, setProperties] = useState<string[]>(FALLBACK_PROPERTIES);
  const [otherTypes, setOtherTypes] = useState<string[]>(FALLBACK_OTHER_TYPES);
  const [defaultProperty, setDefaultProperty] = useState('');
  const [form, setForm] = useState<AssociateForm>({
    associateName: '',
    requesterEmail: '',
    department: '',
    propertyEmployed: '',
    position: '',
    dateHired: '',
  });

  // Fetch all managers on mount
  useEffect(() => {
    axios
      .get(`/api/managers/manager-emails`)
      .then(res => setManagers(res.data.data))
      .catch(() => toast.error('Failed to load managers. Please refresh the page.'));
  }, []);

  useEffect(() => {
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
        const nextDefaultProperty = propertyOptions.find((item) => item.is_default)?.value ?? nextProperties[0] ?? '';
        const nextOtherTypes = Array.isArray(res.data?.other)
          ? res.data.other.map((item: { value: string }) => item.value)
          : [];

        if (nextDepartments.length) setDepartments(nextDepartments);
        if (nextApplications.length) setApplicationsList(nextApplications);
        if (nextProperties.length) setProperties(nextProperties);
        if (nextOtherTypes.length) setOtherTypes(nextOtherTypes);
        setDefaultProperty(nextDefaultProperty);
        setForm(prev => ({
          ...prev,
          propertyEmployed: prev.propertyEmployed || nextDefaultProperty,
        }));
      })
      .catch(() => {
        toast.warning('Using default form dropdown values');
        setDefaultProperty(FALLBACK_PROPERTIES[0] ?? '');
        setForm(prev => ({
          ...prev,
          propertyEmployed: prev.propertyEmployed || FALLBACK_PROPERTIES[0] || '',
        }));
      });
  }, []);

  const updateForm = (field: keyof AssociateForm, value: string) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  const handleDepartmentChange = (value: string) => {
    updateForm('department', value);
    setSelectedManager(null);
  };

  const handleManagerChange = (managername: string) => {
    const found = managers.find(m => m.managername === managername) ?? null;
    setSelectedManager(found);
  };

  const addApplication = () => setApplications(prev => [...prev, { ...EMPTY_APPLICATION }]);
  const removeApplication = (index: number) => setApplications(prev => prev.filter((_, i) => i !== index));
  const updateApplication = (index: number, field: keyof Application, value: string) =>
    setApplications(prev => prev.map((a, i) => i === index ? { ...a, [field]: value } : a));

  const addOther = () => setOthers(prev => [...prev, { ...EMPTY_OTHER }]);
  const removeOther = (index: number) => setOthers(prev => prev.filter((_, i) => i !== index));
  const updateOther = (index: number, field: keyof OtherRequest, value: string) =>
    setOthers(prev => prev.map((o, i) => i === index ? { ...o, [field]: value } : o));

  const filteredManagers = managers.filter(m => m.department === form.department);

  const buildPayload = () => ({
    ...form,
    managerName: selectedManager?.managername ?? '',
    managerEmail: selectedManager?.email ?? '',
    applications,
    others,
  });

  const validateForm = () => {
    if (!form.associateName.trim()) {
      toast.warning("Associate name is required");
      return false;
    }
    if (form.associateName.trim().length < 3) {
      toast.warning("Associate name must be at least 3 characters");
      return false;
    }
    if (form.requesterEmail.trim() && !isValidEmail(form.requesterEmail.trim())) {
      toast.warning("Please enter a valid requester email or leave it blank");
      return false;
    }
    if (!form.department) {
      toast.warning("Please select a department");
      return false;
    }
    if (!form.propertyEmployed) {
      toast.warning("Please select the property employed");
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
    if (!selectedManager) {
      toast.warning("Please select a manager");
      return false;
    }

    for (let i = 0; i < applications.length; i++) {
      const app = applications[i];
      const hasAnyValue = app.application || app.permission || app.remarks;
      if (hasAnyValue) {
        if (!app.application)    { toast.error(`Application #${i + 1}: Select application`); return false; }
        if (!app.permission)     { toast.error(`Application #${i + 1}: Select property`);  return false; }
        if (!app.remarks.trim()) { toast.error(`Application #${i + 1}: Permission and Rights required`);   return false; }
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

    const hasApplication = applications.some(a => a.application && a.permission && a.remarks.trim());
    const hasOther = others.some(o => o.type && o.remarks.trim());

    if (!hasApplication && !hasOther) {
      toast.error("Add at least one valid request");
      return false;
    }

    return true;
  };

  const submitRequest = async () => {
    const data = buildPayload();
    setShowConfirm(false);
    setLoading(true);

    try {
      const res = await axios.post(`/api/submitRequests`, data, { withCredentials: true });
      setSubmittedRequestId(res.data?.requestID || '');
      toast.success('Request submitted successfully!');
      resetForm();
      setPage(1);
      setShowSuccess(true);
    } catch (err: any) {
      console.error("Error submitting request:", err);
      toast.error(err.response?.data?.message || 'Failed to submit request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({ associateName: '', requesterEmail: '', department: '', propertyEmployed: defaultProperty, position: '', dateHired: '' });
    setSelectedManager(null);
    setApplications([{ ...EMPTY_APPLICATION }]);
    setOthers([{ ...EMPTY_OTHER }]);
  };

  return (
    <div>
      <Header />
      <ToastContainer
            position="top-right"
            autoClose={3000}
            hideProgressBar={true}
            toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
          />

      

      <div className="form-container">

        {page === 1 && (
          <div className="card welcome-page">
            <h2>Welcome to the Access Authorization Form</h2>
            <p>
              This form is for requesting access to company systems.<br /><br />
              All submissions are monitored for compliance.<br /><br />
              Please fill out the following details to request access.
              Make sure all information is accurate to ensure timely processing of your request.<br /><br />
              Your request will be reviewed and approved by your manager and MIS.
            </p>
            <button onClick={() => setPage(2)}>PROCEED</button>
          </div>
        )}

        {page === 2 && (
          <div className="card form-page">

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!validateForm()) return;
                setShowConfirm(true);
              }}
            >
              <section className="assoc-info">
                <h3>Associate Information</h3>
                <p>Fields marked with an asterisk (*) are required.</p>

                <label>Associate Name <span style={{ color: 'red' }}>*</span></label>
                <input
                  type="text"
                  maxLength={50}
                  placeholder="e.g. Juan Dela Cruz"
                  value={form.associateName}
                  onChange={(e) => updateForm('associateName', e.target.value)}
                />

                <div className='form-email'>
                <label>Email <span style={{ color: '#666' }}><i>(optional)</i></span></label>
                <p>Input email to receive live status updates</p>
                </div>
                <input
                  type="email"
                  maxLength={100}
                  placeholder="e.g. juandelacruz@company.com"
                  value={form.requesterEmail}
                  onChange={(e) => updateForm('requesterEmail', e.target.value)}
                />

                <label>Department <span style={{ color: 'red' }}>*</span></label>
      
                <select
                  value={form.department}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                >
                  <option value="">Select Department</option>
                  {departments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>

                <label>Property Employed <span style={{ color: 'red' }}>*</span></label>
                <select
                  value={form.propertyEmployed}
                  onChange={(e) => updateForm('propertyEmployed', e.target.value)}
                >
                  <option value="">Select Property</option>
                  {properties.map(p => <option key={p} value={p}>{p}</option>)}
                </select>

                <label>Position <span style={{ color: 'red' }}>*</span></label>
               
                <input
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Front Office Associate"
                  value={form.position}
                  onChange={(e) => updateForm('position', e.target.value)}
                />

                <label>Date Hired <span style={{ color: 'red' }}>*</span></label>
          
                <input
                  type="date"
                  value={form.dateHired}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) => updateForm('dateHired', e.target.value)}
                />

                <label>Manager Name <span style={{ color: 'red' }}>*</span></label>
                
                <select
                  value={selectedManager?.managername ?? ''}
                  onChange={(e) => handleManagerChange(e.target.value)}
                  disabled={!form.department}
                >
                  <option value="">Select Manager</option>
                  {filteredManagers.length > 0 ? (
                    filteredManagers.map(m => (
                      <option key={m.id} value={m.managername}>{m.managername}</option>
                    ))
                  ) : (
                    form.department && <option disabled>No managers available</option>
                  )}
                </select>
              </section>

              <section className="access-request">
                <h3>Access Request</h3>

                <div className="application-req">
                  {applications.map((app, index) => (
                    <div className="req-entry" key={index}>
                      <div className="appreq-row">
                        
                        <label>Application</label>
                        
                        <select
                          value={app.application}
                          onChange={(e) => updateApplication(index, "application", e.target.value)}
                        >
                          <option value="">Select Application</option>
                          {applicationsList.map(a => <option key={a} value={a}>{a}</option>)}
                        </select>

                        <label>
                          Property 
                          {app.application && <span style={{ color: 'red' }}> *</span>}
                        </label>
                        <select
                          value={app.permission}
                          onChange={(e) => updateApplication(index, "permission", e.target.value)}
                        >
                          <option value="">Select Property</option>
                          {properties.map(p => <option key={p} value={p}>{p}</option>)}
                        </select>
                      </div>

                      <div className="remarks-row">
                        
                        <label>Permission & Rights {app.application && <span style={{ color: 'red' }}> *</span>}</label>
                      
                        <textarea
                          rows={1}
                          maxLength={250}
                          placeholder="State the type of access you need. e.g., level 1 access, same with someone's access, etc."
                          value={app.remarks}
                          onChange={(e) => updateApplication(index, "remarks", e.target.value)}
                        />
                      </div>

                      {index > 0 && (
                        <button type="button" className="remove-btn" onClick={() => removeApplication(index)}>
                          − Remove
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" onClick={addApplication}>+ Add Application Request</button>
                </div>

                <div className="other-req">
                  {others.map((item, index) => (
                    <div className="req-entry" key={index}>
                      <div className="otherreq-row">
                        <label>Others</label>
                       <select
                          value={item.type}
                          onChange={(e) => updateOther(index, "type", e.target.value)}
                        >
                          <option value="">Select Type</option>
                          {otherTypes.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>

                        <label>Remarks {item.type && <span style={{ color: 'red' }}> *</span>}</label>
                        <textarea
                          rows={1}
                          maxLength={250}
                          placeholder="Describe your request details"
                          value={item.remarks}
                          required={!!item.type}
                          onChange={(e) => updateOther(index, "remarks", e.target.value)}
                        />
                      </div>

                      {index > 0 && (
                        <button type="button" className="remove-btn" onClick={() => removeOther(index)}>
                          − Remove
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" onClick={addOther}>+ Add Other Request</button>
                </div>
              </section>

              <div className="form-actions">
                <button type="button" onClick={() => setPage(1)}>← Back</button>
                <button type="submit">Submit Request</button>
              </div>
            </form>
          </div>
        )}
      </div>

      {showConfirm && (
        <div className="form-confirm-overlay">
          <div className="form-confirm-modal">
            <h3>SUBMISSION CONFIRMATION</h3>
            <p>
              This form will not be considered valid without the required employee submission
              and manager approval within the system. All requested accounts will be created
              once this form is submitted and approved and received by the MIS Department.
            </p>
            <p>
              Submission of this form by the employee signifies that he/she authorizes
              The Bellevue Manila to obtain relevant and pertinent personal information
              primarily for the purpose of system access identification records.
            </p>
            <p>
              Rest assured that appropriate security controls are implemented
              to protect all personal information submitted.
            </p>
            <div className='form-confirm-actions'>
              <button onClick={submitRequest}>I UNDERSTAND</button>
              <button className="cancel-btn" onClick={() => setShowConfirm(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showSuccess && (
        <div className="form-confirm-overlay">
          <div className="form-confirm-modal">
            <h3>REQUEST SUBMITTED</h3>
            <p>
              Your request has been saved with reference <strong>{submittedRequestId}</strong>.
              If you entered an email address, a confirmation message was attempted there.
            </p>
            <div className='form-confirm-actions' style={{ gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="cancel-btn" onClick={() => setShowSuccess(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
