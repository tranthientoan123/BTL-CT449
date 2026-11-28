const NhaXuatBan = require("../models/NhaXuatBan");
const Sach = require("../models/Sach");
const generateBusinessCode = require("../utils/generateBusinessCode");

const getAll = async (req, res) =>{
    try {
        const nhaXuatBans = await NhaXuatBan.find();

        res.json(nhaXuatBans);
    }catch (error){
        return res.status(500).json({
            message: "Không thể lấy danh sách nhà xuất bản",
            error: error.message
        });
    }
};

const getByID = async (req, res) => {
    try {
        const nhaXuatBan = await NhaXuatBan.findById( req.params.id );

        if (!nhaXuatBan){
            return res.status(404).json({
                message: "Không tìm thấy nhà xuất bản"
            });
        }

        res.json(nhaXuatBan);

    }catch (error){
        res.status(500).json({
            message: "Lỗi tìm nhà xuất bản",
            error: error.message
        });
    }
};

const create = async (req, res) =>{
    try {
        const nhaXuatBan = new NhaXuatBan({
            maNXB: await generateBusinessCode("nhaXuatBan", "NXB"),
            tenNXB: req.body.tenNXB,
            diaChi: req.body.diaChi
        })

        const result = await nhaXuatBan.save();
        res.status(201).json(result);

    }catch (error){
        res.status(error.code === 11000 ? 409 : 400).json({
            message: error.code === 11000 ? "Mã nhà xuất bản đã tồn tại" : "Lỗi thêm nhà xuất bản",
            error: error.message
        });
    }
};

const update = async (req, res) =>{
    try {
        const nhaXuatBan = await NhaXuatBan.findByIdAndUpdate(
            req.params.id ,
            {
                tenNXB: req.body.tenNXB,
                diaChi: req.body.diaChi 
            },
            {
                returnDocument: "after",
                runValidators: true
            }
        )

        if (!nhaXuatBan){
            return res.status(404).json({
                message: "Không tìm thấy nhà xuất bản"
            })
        }

        res.json(nhaXuatBan);

    }catch (error){
        res.status(400).json({
            message: "Không thể cập nhật",
            error: error.message
        })
    }
};


const remove = async (req, res) =>{
    try {
        const coSach = await Sach.exists({ nhaXuatBanId: req.params.id });
        if (coSach) {
            return res.status(409).json({
                message: "Không thể xóa nhà xuất bản đang được sách tham chiếu"
            });
        }

        const nhaXuatBan = await NhaXuatBan.findByIdAndDelete( req.params.id );

        if (!nhaXuatBan){
            return res.status(404).json({
                message: "Không tìm thấy nhà xuất bản"
            })
        }

        res.json({
            message: "Xóa thành công"
        });
    }catch (error){
        res.status(500).json({
            message: "Không thể xóa nhà xuất bản",
            error: error.message
        });
        
    }
};


module.exports = {
    getAll, 
    getByID,
    create,
    update,
    remove
};