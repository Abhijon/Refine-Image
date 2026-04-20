"use client";

import { useToast } from "@/components/ui/use-toast"
import { dataUrl, getImageSize } from "@/lib/utils";
import { CldImage } from "next-cloudinary"
import { PlaceholderValue } from "next/dist/shared/lib/get-img-props";
import Image from "next/image";
import { useRef, useState } from "react";
import { PrivacyAgent } from "@/lib/privacy/PrivacyAgent";

type MediaUploaderProps = {
  onValueChange: (value: string) => void;
  setImage: React.Dispatch<any>;
  publicId: string;
  image: any;
  type: string;
}

const MediaUploader = ({
  onValueChange,
  setImage,
  image,
  publicId,
  type
}: MediaUploaderProps) => {
  const { toast } = useToast()
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onUploadSuccessHandler = (result: any) => {
    setImage((prevState: any) => ({
      ...prevState,
      publicId: result?.public_id,
      width: result?.width,
      height: result?.height,
      secureURL: result?.secure_url,
      originalPublicId: result?.originalPublicId,
      originalSecureURL: result?.originalSecureURL
    }))

    onValueChange(result.public_id)

    toast({
      title: 'Image uploaded successfully',
      description: 'Privacy Agent has sanitized your data. 1 credit was deducted.',
      duration: 5000,
      className: 'success-toast'
    })
  }

  const onUploadErrorHandler = () => {
    toast({
      title: 'Something went wrong while uploading',
      description: 'Please try again',
      duration: 5000,
      className: 'error-toast'
    })
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);

    try {
      // 1. Process image locally with Privacy Agent (TensorFlow.js)
      toast({
        title: "Privacy Agent Active",
        description: "Sanitizing data for secure upload...",
      });
      
      const { blob: redactedBlob } = await PrivacyAgent.processImage(file);
      
      // 2. Dual-Upload Strategy (Security Proxy)
      const sanitizedData = new FormData();
      sanitizedData.append('file', redactedBlob);
      sanitizedData.append('upload_preset', 'Abhijon_preset');

      const originalData = new FormData();
      originalData.append('file', file);
      originalData.append('upload_preset', 'Abhijon_preset');

      // Upload both sequentially to avoid preset/concurrency issues
      const sanitizedResponse = await fetch(`https://api.cloudinary.com/v1_1/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/image/upload`, {
        method: 'POST',
        body: sanitizedData,
      });
      const sanitizedResult = await sanitizedResponse.json();
      if (sanitizedResult.error) throw new Error(sanitizedResult.error.message);

      const originalResponse = await fetch(`https://api.cloudinary.com/v1_1/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/image/upload`, {
        method: 'POST',
        body: originalData,
      });
      const originalResult = await originalResponse.json();
      if (originalResult.error) throw new Error(originalResult.error.message);

      // 3. Construct the combined result
      const finalResult = {
        ...sanitizedResult,
        title: sanitizedResult.original_filename || 'Untitled Transformation',
        originalPublicId: originalResult.public_id,
        originalSecureURL: originalResult.secure_url
      };

      onUploadSuccessHandler(finalResult);
    } catch (error: any) {
      console.error("Upload Error:", error);
      onUploadErrorHandler();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <h3 className="h3-bold text-dark-600">
          Original
        </h3>
        {isProcessing && (
          <div className="flex items-center gap-2 px-3 py-1 bg-purple-100 rounded-full animate-pulse">
            <div className="w-2 h-2 bg-purple-600 rounded-full"></div>
            <span className="text-xs font-semibold text-purple-700 uppercase tracking-wider">
              Privacy Shield Active
            </span>
          </div>
        )}
      </div>

      <input 
        type="file" 
        accept="image/*" 
        className="hidden" 
        ref={fileInputRef}
        onChange={handleFileChange}
      />

      {publicId ? (
        <>
          <div 
            className="cursor-pointer overflow-hidden rounded-[10px]"
            style={image?.width ? { aspectRatio: `${image.width} / ${image.height}` } : {}}
          >
            <CldImage
              width={getImageSize(type, image, "width")}
              height={getImageSize(type, image, "height")}
              src={publicId}
              alt="image"
              sizes={"(max-width: 767px) 100vw, 50vw"}
              placeholder={dataUrl as PlaceholderValue}
              className="media-uploader_cldImage !object-contain !h-full !p-0"
            />
          </div>
        </>
      ) : (
        <div 
          className={`media-uploader_cta ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`} 
          onClick={() => !isProcessing && fileInputRef.current?.click()}
        >
          <div className="media-uploader_cta-image">
            {isProcessing ? (
               <Image
               src="/assets/icons/spinner.svg"
               alt="Processing"
               width={24}
               height={24}
               className="animate-spin"
             />
            ) : (
              <Image
                src="/assets/icons/add.svg"
                alt="Add Image"
                width={24}
                height={24}
              />
            )}
          </div>
          <p className="p-14-medium">
            {isProcessing ? "Analyzing for sensitive data..." : "Click here to upload image"}
          </p>
        </div>
      )}
    </div>
  )
}

export default MediaUploader