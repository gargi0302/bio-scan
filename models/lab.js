const mongoose = require('mongoose');

const labSchema = new mongoose.Schema({
    labname: {
        type: String,
        required: true,
        unique: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password:{
        type: String,
        required: true
    },
    phone: {
        type: Number,
        required: true,
        unique: true,
        validate: {
    validator: function (v) {
      return /^\d{10}$/.test(v); // must be exactly 10 digits
    },
    message: props => `${props.value} is not a valid 10-digit phone number!`
        }
    },
    address: {
        type: String,
    },
    licenseNumber: {
        type: String,
        required: true,
        unique: true
    },
   
    createdAt: {
        type: Date,
        required: true,
        default: Date.now
    },
    testsConducted: { 
        type: Number, 
        default: 0 
    },
    pendingReports: { 
        type: Number, 
        default: 0 
    },
    earnings: { 
        type: Number, 
        default: 0 
    },
    rating: { 
        type: Number, 
        default: 4.5 
    },
});

module.exports = mongoose.model('Lab', labSchema);