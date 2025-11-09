require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
app.use(express.json());
app.use(cors()); 

mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/doctorApp', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
}).then(() => console.log('MongoDB connected')).catch(err => console.error(err));

const UserSchema = new mongoose.Schema({
  name: String,
  contact: String,
  email: String,
  password: String, 
  role: { type: String, enum: ['user', 'doctor'], default: 'user' },
  appointments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' }],
});
const User = mongoose.model('User', UserSchema);

const DoctorSchema = new mongoose.Schema({
  name: String,
  spec: String,
  img: String,
});
const Doctor = mongoose.model('Doctor', DoctorSchema);

const AppointmentSchema = new mongoose.Schema({
  doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor' },
  doctorName: String,
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userName: String,
  userContact: String,
  date: String,
  time: String,
  reason: String,
  status: { type: String, default: 'upcoming' },
  createdAt: { type: Date, default: Date.now },
});
const Appointment = mongoose.model('Appointment', AppointmentSchema);


async function seedDoctors() {
  const count = await Doctor.countDocuments();
  if (count === 0) {
    const doctors = [
      { name: 'Dr. Neha Sharma', spec: 'Cardiologist', img: 'https://images.unsplash.com/photo-1550831107-1553da8c8464?q=80&w=800&auto=format&fit=crop&ixlib=rb-4.0.3&s=1' },
      { name: 'Dr. Rajesh Kumar', spec: 'Dermatologist', img: 'https://images.unsplash.com/photo-1584467735878-8be1c2b02d4a?q=80&w=800&auto=format&fit=crop&ixlib=rb-4.0.3&s=2' },
      { name: 'Dr. Priya Singh', spec: 'Gynaecologist', img: 'https://images.unsplash.com/photo-1580281657521-28b4a8b6f2ea?q=80&w=800&auto=format&fit=crop&ixlib=rb-4.0.3&s=3' },
      { name: 'Dr. Amit Verma', spec: 'Orthopedic', img: 'https://images.unsplash.com/photo-1551601651-1d4b3b9a0bfc?q=80&w=800&auto=format&fit=crop&ixlib=rb-4.0.3&s=4' },
      { name: 'Dr. Sneha Gupta', spec: 'Pediatrician', img: 'https://images.unsplash.com/photo-1580281657521-28b4a8b6f2ea?q=80&w=800&auto=format&fit=crop&ixlib=rb-4.0.3&s=5' },
      { name: 'Dr. Vikram Joshi', spec: 'Neurologist', img: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?q=80&w=800&auto=format&fit=crop&ixlib=rb-4.0.3&s=6' },
    ];
    await Doctor.insertMany(doctors);
    console.log('Doctors seeded');
  }
}
seedDoctors();

function authenticateToken(req, res, next) {
  const token = req.header('Authorization')?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied' });
  jwt.verify(token, process.env.JWT_SECRET || 'secretkey', (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

app.post('/api/signup', async (req, res) => {
  const { name, contact, email, password, role } = req.body;
  if (!name || !contact || !email || !password) return res.status(400).json({ error: 'All fields required' });
  const existing = await User.findOne({ $or: [{ email }, { contact }] });
  if (existing) return res.status(400).json({ error: 'User exists' });
  const hashedPass = await bcrypt.hash(password, 10);
  const user = new User({ name, contact, email, password: hashedPass, role });
  await user.save();
  res.json({ message: 'Signup successful' });
});

app.post('/api/login', async (req, res) => {
  const { id, password } = req.body; 
  const user = await User.findOne({ $or: [{ email: id }, { contact: id }] });
  if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET || 'secretkey');
  res.json({ token, user: { id: user._id, name: user.name, role: user.role } });
});

app.post('/api/send-otp', (req, res) => {
  const { email, contact } = req.body;
  if (!email && !contact) return res.status(400).json({ error: 'Email or contact required' });
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  console.log(`OTP for ${email || contact}: ${otp}`);
  res.json({ message: 'OTP sent', otp }); 
});

app.post('/api/verify-otp', (req, res) => {
  const { otp } = req.body;
  res.json({ message: 'OTP verified' });
});

app.get('/api/doctors', async (req, res) => {
  const doctors = await Doctor.find();
  res.json(doctors);
});

app.post('/api/appointments', authenticateToken, async (req, res) => {
  const { doctorId, date, time, reason } = req.body;
  const doctor = await Doctor.findById(doctorId);
  if (!doctor) return res.status(404).json({ error: 'Doctor not found' });
  const appt = new Appointment({
    doctorId, doctorName: doctor.name, userId: req.user.id, userName: req.user.name, userContact: req.user.contact, date, time, reason,
  });
  await appt.save();
  await User.findByIdAndUpdate(req.user.id, { $push: { appointments: appt._id } });
  res.json({ message: 'Appointment booked' });
});

app.get('/api/appointments/user', authenticateToken, async (req, res) => {
  const appts = await Appointment.find({ userId: req.user.id }).populate('doctorId');
  res.json(appts);
});

app.get('/api/appointments/doctor', authenticateToken, async (req, res) => {
  if (req.user.role !== 'doctor') return res.status(403).json({ error: 'Doctor access only' });
  const doctor = await Doctor.findOne({ name: new RegExp(req.user.name.split(' ')[1] || req.user.name, 'i') }) || await Doctor.findOne();
  const appts = await Appointment.find({ doctorId: doctor._id }).populate('userId');
  res.json(appts);
});

app.listen(3000, () => console.log('Server running on http://localhost:3000'));