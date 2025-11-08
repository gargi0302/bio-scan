const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        required: true
    },
    phonenumber: {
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
    age: {
        type: Number,
        min: 1
    },
    gender: {
        type: String,
        required: true,
        enum: ['male','female']
    },
    bloodgrp: {
        type: String,
        required: true,
        enum: ['A_pos', 'A_neg', 'B_pos', 'B_neg', 'AB_pos', 'AB_neg', 'O_pos', 'O_neg']
    },
    pastdiseasehistory: {
        type: Boolean,
        required: true
    },
    pastdiseasedetails: {
        type: String,                
        required: function() { return this.pastdiseasehistory === true; }
    },
    allergies: {
        type: Boolean,
        required: true
    },
    allergydetails: {
        type: String,            
        required: function() { return this.allergies === true; }
    },
    
    mobility:{
        type: String,
        required: true,
        enum: ['low','medium', 'high']
    },
    dietaryrestrictions: {
        type: Boolean,
        required: true
    },
    address: {
    type: String,
    required: true,
    trim: true,
  },
    

    
});

module.exports = mongoose.model('User', userSchema);