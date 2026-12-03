import multer from "multer";
import path from "path";

const upload = multer.diskStorage({
    destination: "",
    filename: ""

})

